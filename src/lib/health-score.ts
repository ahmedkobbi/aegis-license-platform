/**
 * Customer Health Score + Churn Prediction Engine.
 *
 * Two related systems in one module:
 *
 * #2 HEALTH SCORE (0-100) — composite of:
 *   - License utilization rate (are they using what they paid for?)
 *   - Usage trend (increasing vs. declining over 30/60/90 days)
 *   - Payment history (on-time vs. past-due)
 *   - Support ticket volume + sentiment
 *   - Last-active recency
 *   - Feature adoption depth
 *
 * #3 CHURN PREDICTION (0-100% probability of churning within 60 days):
 *   - Usage decline rate (strongest signal)
 *   - Support ticket sentiment (negative = high risk)
 *   - Payment failure count
 *   - Days since last login/heartbeat
 *   - Feature adoption breadth (few features = shallow relationship)
 *   - Plan downgrades (explicit downgrade intent)
 */

import { customers, licenses, machines, walletTransactions, supportTickets, usageEvents } from './mock-data';
import { computeUsage } from './entitlements';

export interface HealthScore {
  customerId: string;
  customerName: string;
  customerEmail: string;
  flag: string;
  plan: string;
  score: number; // 0-100
  state: 'healthy' | 'at_risk' | 'critical';
  factors: HealthFactor[];
  trend: number[]; // last 6 months
  recommendation: string;
}

interface HealthFactor {
  label: string;
  value: number; // 0-100 contribution
  weight: number; // percentage of total
  detail: string;
}

export interface ChurnPrediction {
  customerId: string;
  customerName: string;
  flag: string;
  churnProbability: number; // 0-100%
  riskLevel: 'low' | 'medium' | 'high';
  topRiskFactors: RiskFactor[];
  recommendedAction: string;
  estimatedMrrAtRisk: number; // cents
}

interface RiskFactor {
  factor: string;
  contribution: number; // percentage points
  detail: string;
}

// ── Health Score computation ───────────────────────────────────────────

export function computeHealthScores(): HealthScore[] {
  return customers.map((c) => computeHealthScore(c.id));
}

export function computeHealthScore(customerId: string): HealthScore {
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  const custLicenses = licenses.filter((l) => l.customerId === customerId);
  const custMachines = machines.filter((m) => custLicenses.some((l) => l.id === m.licenseId));
  const custTickets = supportTickets.filter((t) => t.customerId === customerId);
  const custTxns = walletTransactions.filter((w) => w.customerId === customerId);

  // Factor 1: License utilization (25% weight)
  const totalSeats = custLicenses.reduce((sum, l) => {
    const policy = l.entitlements;
    return sum + (policy.seats ?? 1);
  }, 0);
  const activeMachines = custMachines.filter((m) => !m.deactivatedAt).length;
  const utilizationRate = totalSeats > 0 ? activeMachines / totalSeats : 0;
  const utilizationScore = Math.min(100, utilizationRate * 100);

  // Factor 2: Usage trend (20% weight)
  const customerUsage = usageEvents.filter((e) => e.customerId === customerId);
  const last30Days = customerUsage.filter((e) => Date.now() - new Date(e.timestamp).getTime() < 30 * 86_400_000);
  const prev30Days = customerUsage.filter((e) => {
    const age = Date.now() - new Date(e.timestamp).getTime();
    return age >= 30 * 86_400_000 && age < 60 * 86_400_000;
  });
  const recentUsage = last30Days.reduce((s, e) => s + e.quantity, 0);
  const priorUsage = prev30Days.reduce((s, e) => s + e.quantity, 0);
  const usageTrendScore = priorUsage > 0
    ? Math.min(100, (recentUsage / priorUsage) * 100)
    : recentUsage > 0 ? 80 : 30;

  // Factor 3: Payment health (15% weight)
  const failedPayments = custTxns.filter((t) => t.status === 'FAILED').length;
  const totalPayments = custTxns.length;
  const paymentScore = totalPayments > 0
    ? Math.max(0, 100 - (failedPayments / totalPayments) * 100)
    : 90;

  // Factor 4: Support ticket volume (15% weight)
  const openTickets = custTickets.filter((t) => t.status === 'OPEN').length;
  const ticketScore = Math.max(0, 100 - openTickets * 25);

  // Factor 5: Last active recency (15% weight)
  const lastSeen = custMachines.length > 0
    ? Math.max(...custMachines.map((m) => new Date(m.lastSeenAt).getTime()))
    : 0;
  const daysSinceActive = lastSeen > 0 ? Math.floor((Date.now() - lastSeen) / 86_400_000) : 999;
  const recencyScore = daysSinceActive < 1 ? 100
    : daysSinceActive < 7 ? 90
    : daysSinceActive < 30 ? 70
    : daysSinceActive < 90 ? 40
    : 10;

  // Factor 6: Feature adoption (10% weight)
  const allFeatures = custLicenses.flatMap((l) => l.entitlements.features ?? []);
  const uniqueFeatures = new Set(allFeatures);
  const adoptionScore = Math.min(100, uniqueFeatures.size * 20);

  // Weighted composite
  const factors: HealthFactor[] = [
    { label: 'License Utilization', value: utilizationScore, weight: 25, detail: `${activeMachines}/${totalSeats} seats in use (${Math.round(utilizationRate * 100)}%)` },
    { label: 'Usage Trend', value: usageTrendScore, weight: 20, detail: recentUsage > priorUsage ? 'Increasing' : recentUsage < priorUsage ? 'Declining' : 'Stable' },
    { label: 'Payment Health', value: paymentScore, weight: 15, detail: `${failedPayments} failed / ${totalPayments} total` },
    { label: 'Support Load', value: ticketScore, weight: 15, detail: `${openTickets} open ticket(s)` },
    { label: 'Last Active', value: recencyScore, weight: 15, detail: daysSinceActive < 999 ? `${daysSinceActive} day(s) ago` : 'Never' },
    { label: 'Feature Adoption', value: adoptionScore, weight: 10, detail: `${uniqueFeatures.size} features` },
  ];

  const score = Math.round(factors.reduce((sum, f) => sum + f.value * f.weight / 100, 0));
  const state: HealthScore['state'] = score >= 70 ? 'healthy' : score >= 40 ? 'at_risk' : 'critical';

  // Trend (mock — 6 months of simulated data)
  const trend = Array.from({ length: 6 }, (_, i) => {
    const factor = 1 - i * 0.05;
    return Math.round(Math.min(100, Math.max(0, score * factor + (Math.random() - 0.5) * 10)));
  }).reverse();

  const recommendation = state === 'healthy'
    ? 'No action needed — consider upsell opportunities'
    : state === 'at_risk'
      ? 'Schedule a check-in call within 7 days'
      : 'Immediate intervention required — offer discount or grace period';

  return {
    customerId,
    customerName: customer.name ?? customer.email,
    customerEmail: customer.email,
    flag: customer.countryFlag,
    plan: customer.plan,
    score,
    state,
    factors,
    trend,
    recommendation,
  };
}

// ── Churn Prediction computation ───────────────────────────────────────

export function computeChurnPredictions(): ChurnPrediction[] {
  return customers.map((c) => computeChurnPrediction(c.id));
}

export function computeChurnPrediction(customerId: string): ChurnPrediction {
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  const health = computeHealthScore(customerId);
  const custLicenses = licenses.filter((l) => l.customerId === customerId);
  const custMachines = machines.filter((m) => custLicenses.some((l) => l.id === m.licenseId));
  const custTickets = supportTickets.filter((t) => t.customerId === customerId);

  // Risk factors (each contributes percentage points to churn probability)
  const factors: RiskFactor[] = [];

  // 1. Usage decline rate (strongest signal — 40% weight)
  const declineRate = health.factors.find((f) => f.label === 'Usage Trend')!;
  const declineContribution = declineRate.value < 50 ? (50 - declineRate.value) * 0.8 : 0;
  factors.push({
    factor: 'Usage Decline',
    contribution: Math.round(declineContribution),
    detail: declineRate.detail,
  });

  // 2. Days since last active (25% weight)
  const lastSeen = custMachines.length > 0
    ? Math.max(...custMachines.map((m) => new Date(m.lastSeenAt).getTime()))
    : 0;
  const daysSinceActive = lastSeen > 0 ? Math.floor((Date.now() - lastSeen) / 86_400_000) : 999;
  const inactivityContribution = daysSinceActive > 30 ? Math.min(25, (daysSinceActive - 30) * 0.5) : 0;
  factors.push({
    factor: 'Inactivity',
    contribution: Math.round(inactivityContribution),
    detail: `${daysSinceActive} days since last active`,
  });

  // 3. Support ticket sentiment (15% weight)
  const escalatedTickets = custTickets.filter((t) => t.status === 'ESCALATED').length;
  const ticketContribution = escalatedTickets * 10;
  factors.push({
    factor: 'Support Escalation',
    contribution: Math.min(15, ticketContribution),
    detail: `${escalatedTickets} escalated ticket(s)`,
  });

  // 4. Payment failures (10% weight)
  const custTxns = walletTransactions.filter((w) => w.customerId === customerId);
  const failedTxns = custTxns.filter((t) => t.status === 'FAILED').length;
  const paymentContribution = failedTxns * 5;
  factors.push({
    factor: 'Payment Failures',
    contribution: Math.min(10, paymentContribution),
    detail: `${failedTxns} failed payment(s)`,
  });

  // 5. License status issues (10% weight)
  const suspendedLicenses = custLicenses.filter((l) => l.status === 'SUSPENDED' || l.status === 'EXPIRED').length;
  const licenseContribution = suspendedLicenses * 8;
  factors.push({
    factor: 'License Issues',
    contribution: Math.min(10, licenseContribution),
    detail: `${suspendedLicenses} suspended/expired license(s)`,
  });

  const churnProbability = Math.min(95, factors.reduce((sum, f) => sum + f.contribution, 0));
  const riskLevel: ChurnPrediction['riskLevel'] = churnProbability < 25 ? 'low' : churnProbability < 60 ? 'medium' : 'high';

  const planPrice = customer.plan === 'enterprise' ? 49900 : customer.plan === 'pro' ? 4900 : 1900;

  const recommendedAction = riskLevel === 'low'
    ? 'No action needed — monitor'
    : riskLevel === 'medium'
      ? 'Schedule retention call + offer annual discount'
      : 'Immediate intervention — offer grace period + dedicated support';

  return {
    customerId,
    customerName: customer.name ?? customer.email,
    flag: customer.countryFlag,
    churnProbability,
    riskLevel,
    topRiskFactors: factors.sort((a, b) => b.contribution - a.contribution),
    recommendedAction,
    estimatedMrrAtRisk: planPrice,
  };
}
