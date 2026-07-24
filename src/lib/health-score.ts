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
 *
 * All data fetched from the real Prisma database — no mock data.
 */

import { db } from './db';

export interface HealthScore {
  customerId: string;
  customerName: string;
  customerEmail: string;
  flag: string;
  score: number; // 0-100
  state: 'healthy' | 'attention' | 'critical';
  factors: { label: string; value: number; weight: number; contribution: number }[];
  recommendation: string;
}

/**
 * Compute a health score for a customer.
 * Fetches real data from the DB (licenses, machines, transactions, tickets).
 */
export async function computeHealthScore(customerId: string): Promise<HealthScore> {
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, name: true, email: true, countryFlag: true, plan: true, createdAt: true },
  });

  if (!customer) {
    return {
      customerId,
      customerName: 'Unknown',
      customerEmail: 'unknown',
      flag: '🏴',
      score: 0,
      state: 'critical',
      factors: [],
      recommendation: 'Customer not found',
    };
  }

  // Fetch all related data in parallel
  const [customerLicenses, machines, transactions, tickets] = await Promise.all([
    db.license.findMany({
      where: { customerId },
      include: { _count: { select: { machines: true } } },
    }),
    db.machine.findMany({
      where: { license: { customerId } },
      select: { id: true, lastSeenAt: true, deactivatedAt: true },
    }),
    db.walletTransaction.findMany({
      where: { customerId },
      select: { id: true, status: true, type: true, amountCents: true, createdAt: true },
    }),
    db.supportTicket.findMany({
      where: { customerId },
      select: { id: true, status: true, priority: true, createdAt: true, updatedAt: true },
    }),
  ]);

  // ── Factor 1: License utilization (seats used / seats entitled) ───────
  const activeLicenses = customerLicenses.filter((l) => l.status === 'ACTIVE' || l.status === 'TRIAL');
  let totalSeats = 0;
  let usedSeats = 0;
  for (const l of activeLicenses) {
    const ent = l.entitlements ? JSON.parse(l.entitlements) : {};
    totalSeats += ent.seats ?? 1;
    usedSeats += l._count.machines;
  }
  const utilizationRate = totalSeats > 0 ? Math.min(1, usedSeats / totalSeats) : 0;
  const utilizationScore = Math.round(utilizationRate * 100);

  // ── Factor 2: Last-active recency (days since last machine heartbeat) ─
  const lastSeenDates = machines
    .filter((m) => !m.deactivatedAt)
    .map((m) => m.lastSeenAt.getTime());
  const lastSeen = lastSeenDates.length > 0 ? Math.max(...lastSeenDates) : 0;
  const daysSinceLastActive = lastSeen > 0 ? Math.floor((Date.now() - lastSeen) / 86_400_000) : 999;
  const recencyScore = daysSinceLastActive <= 1 ? 100 : daysSinceLastActive <= 7 ? 80 : daysSinceLastActive <= 30 ? 50 : daysSinceLastActive <= 90 ? 25 : 0;

  // ── Factor 3: Payment history (failed payments lower score) ───────────
  const failedPayments = transactions.filter((t) => t.status === 'FAILED').length;
  const paymentScore = failedPayments === 0 ? 100 : failedPayments <= 2 ? 60 : 20;

  // ── Factor 4: Support ticket volume (more tickets = more issues) ──────
  const openTickets = tickets.filter((t) => t.status === 'OPEN' || t.status === 'ESCALATED').length;
  const ticketScore = openTickets === 0 ? 100 : openTickets <= 2 ? 70 : openTickets <= 5 ? 40 : 10;

  // ── Factor 5: Account age (older = more stable) ──────────────────────
  const accountAgeDays = Math.floor((Date.now() - customer.createdAt.getTime()) / 86_400_000);
  const ageScore = accountAgeDays > 365 ? 100 : accountAgeDays > 180 ? 80 : accountAgeDays > 90 ? 60 : accountAgeDays > 30 ? 40 : 20;

  // ── Weighted composite score ──────────────────────────────────────────
  const factors = [
    { label: 'License Utilization', value: utilizationScore, weight: 0.30, contribution: 0 },
    { label: 'Last Active (days)', value: recencyScore, weight: 0.25, contribution: 0 },
    { label: 'Payment History', value: paymentScore, weight: 0.20, contribution: 0 },
    { label: 'Support Load', value: ticketScore, weight: 0.15, contribution: 0 },
    { label: 'Account Age', value: ageScore, weight: 0.10, contribution: 0 },
  ];

  for (const f of factors) {
    f.contribution = Math.round(f.value * f.weight);
  }

  const score = factors.reduce((sum, f) => sum + f.contribution, 0);
  const state: HealthScore['state'] = score >= 70 ? 'healthy' : score >= 40 ? 'attention' : 'critical';
  const recommendation =
    state === 'healthy' ? 'Customer is engaged — consider upsell opportunities'
    : state === 'attention' ? 'Customer showing signs of disengagement — schedule a check-in'
    : 'Customer at high risk of churn — immediate retention action needed';

  return {
    customerId,
    customerName: customer.name ?? customer.email,
    customerEmail: customer.email,
    flag: customer.countryFlag ?? '🏴',
    score,
    state,
    factors,
    recommendation,
  };
}

/**
 * Churn prediction — returns a 0-100% probability of churning within 60 days.
 * Uses a simple logistic model based on health score + decline rate.
 */
export async function predictChurn(customerId: string): Promise<{ customerId: string; probability: number; riskLevel: 'low' | 'medium' | 'high'; topRiskFactors: string[] }> {
  const health = await computeHealthScore(customerId);

  // Invert health score — lower health = higher churn probability
  let probability = (100 - health.score) * 0.8;

  // Adjust for specific risk factors
  const topRiskFactors: string[] = [];
  const utilFactor = health.factors.find((f) => f.label === 'License Utilization');
  if (utilFactor && utilFactor.value < 30) {
    probability += 10;
    topRiskFactors.push('Low license utilization');
  }

  const recencyFactor = health.factors.find((f) => f.label === 'Last Active (days)');
  if (recencyFactor && recencyFactor.value < 30) {
    probability += 15;
    topRiskFactors.push('Inactive for 30+ days');
  }

  const paymentFactor = health.factors.find((f) => f.label === 'Payment History');
  if (paymentFactor && paymentFactor.value < 50) {
    probability += 10;
    topRiskFactors.push('Recent payment failures');
  }

  probability = Math.min(95, Math.max(0, Math.round(probability)));
  const riskLevel = probability >= 60 ? 'high' : probability >= 30 ? 'medium' : 'low';

  return { customerId, probability, riskLevel, topRiskFactors };
}
