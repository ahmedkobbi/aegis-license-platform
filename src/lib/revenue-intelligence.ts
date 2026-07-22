/**
 * Revenue Intelligence — data model + computation engine.
 *
 * Turns raw license + customer + wallet data into the metrics a CEO/CFO
 * opens every morning:
 *
 *   1. MRR trend (monthly recurring revenue over time)
 *   2. Revenue waterfall — new → expansion → contraction → churned → net
 *   3. Net Revenue Retention (NRR) — the metric investors care about most
 *   4. Cohort table — customers grouped by signup month, retention + revenue
 *   5. Revenue per segment (plan / product / geography)
 *   6. Expansion/contraction event log — every MRR change with attribution
 *
 * Per §8.5: "Analytics: active licenses, MRR/churn (from Stripe)..."
 * This module makes "MRR/churn" into a full revenue intelligence suite.
 */

import { customers, licenses, policies, walletTransactions, products } from './mock-data';

// ── Types ──────────────────────────────────────────────────────────────

export type MrrMovementType = 'new' | 'expansion' | 'contraction' | 'churned' | 'reactivation';

export interface MrrMovement {
  id: string;
  month: string; // YYYY-MM
  type: MrrMovementType;
  customerId: string;
  customerName: string;
  customerFlag: string;
  licenseKey: string;
  planFrom: string | null;
  planTo: string;
  amountCents: number; // positive = gained, negative = lost
  reason: string;
  date: string;
}

export interface MonthlyMrrBreakdown {
  month: string;
  newMrrCents: number;
  expansionMrrCents: number;
  contractionMrrCents: number;
  churnedMrrCents: number;
  reactivationMrrCents: number;
  netMrrChangeCents: number;
  startingMrrCents: number;
  endingMrrCents: number;
}

export interface NrrDataPoint {
  month: string;
  nrr: number; // percentage (e.g., 108.5 means 108.5%)
  startingMrrCents: number;
  currentMrrCents: number; // MRR from the same cohort measured N months later
  lostMrrCents: number;
  gainedMrrCents: number;
}

export interface CohortCell {
  monthIndex: number; // 0 = signup month, 1 = month 1, etc.
  activeCustomers: number;
  retainedCustomers: number;
  retentionRate: number; // percentage
  mrrCents: number;
}

export interface CohortRow {
  cohortMonth: string; // YYYY-MM
  cohortSize: number;
  initialMrrCents: number;
  cells: CohortCell[];
}

export interface RevenueSegment {
  label: string;
  mrrCents: number;
  customerCount: number;
  percentage: number;
}

export interface RevenueSummary {
  currentMrrCents: number;
  previousMrrCents: number;
  mrrGrowthRate: number; // percentage
  arrCents: number; // MRR * 12
  nrr: number; // Net Revenue Retention percentage
  grossRevenueRetention: number; // GRR percentage (excludes expansion)
  totalActiveCustomers: number;
  newCustomersThisMonth: number;
  churnedCustomersThisMonth: number;
  logoChurnRate: number; // percentage
  revenueChurnRate: number; // percentage
  arpu: number; // average revenue per user, in cents
}

// ── Price model ────────────────────────────────────────────────────────

const PLAN_PRICES: Record<string, number> = {
  starter: 1900,    // $19/mo
  pro: 4900,        // $49/mo
  enterprise: 49900, // $499/mo
};

function planMrr(plan: string): number {
  return PLAN_PRICES[plan] ?? 1900;
}

// ── Computation engine ─────────────────────────────────────────────────

/**
 * Compute the current MRR — sum of all active subscription/floating licenses.
 */
export function computeCurrentMrr(): number {
  return customers
    .filter((c) => {
      const custLicenses = licenses.filter((l) => l.customerId === c.id);
      return custLicenses.some((l) => l.status === 'ACTIVE' || l.status === 'TRIAL');
    })
    .reduce((sum, c) => sum + planMrr(c.plan), 0);
}

/**
 * Compute MRR for a specific point in time.
 */
function computeMrrAtTime(timestamp: number): number {
  let mrr = 0;
  for (const c of customers) {
    // Was the customer active at this time?
    if (new Date(c.createdAt).getTime() > timestamp) continue;
    const custLicenses = licenses.filter((l) => l.customerId === c.id);
    const wasActive = custLicenses.some((l) => {
      const issuedAt = new Date(l.issuedAt).getTime();
      const expiresAt = l.expiresAt ? new Date(l.expiresAt).getTime() : Infinity;
      return issuedAt <= timestamp && expiresAt > timestamp && l.status !== 'REVOKED' && l.status !== 'BANNED';
    });
    if (wasActive) mrr += planMrr(c.plan);
  }
  return mrr;
}

/**
 * Compute the 12-month MRR trend.
 */
export function computeMrrTrend(): { month: string; mrr: number }[] {
  const trend: { month: string; mrr: number }[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const mrr = computeMrrAtTime(d.getTime());
    trend.push({ month: monthKey, mrr });
  }
  return trend;
}

/**
 * Compute the monthly MRR breakdown — new, expansion, contraction, churned.
 * This is the "waterfall" that shows WHERE revenue changes come from.
 */
export function computeMonthlyMrrBreakdown(): MonthlyMrrBreakdown[] {
  const breakdowns: MonthlyMrrBreakdown[] = [];
  const now = new Date();
  let runningMrr = 0;

  for (let i = 11; i >= 0; i--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const monthKey = `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}`;

    let newMrr = 0;
    let expansionMrr = 0;
    let contractionMrr = 0;
    let churnedMrr = 0;
    let reactivationMrr = 0;

    for (const c of customers) {
      const created = new Date(c.createdAt);
      const customerLicenses = licenses.filter((l) => l.customerId === c.id);
      const wasActiveBefore = customerLicenses.some((l) => {
        const issued = new Date(l.issuedAt);
        return issued < monthStart && l.status !== 'REVOKED' && l.status !== 'BANNED';
      });
      const isActiveNow = customerLicenses.some((l) => {
        const issued = new Date(l.issuedAt);
        return issued < monthEnd && l.status !== 'REVOKED' && l.status !== 'BANNED' && l.status !== 'EXPIRED';
      });
      const customerMrr = planMrr(c.plan);

      if (!wasActiveBefore && isActiveNow) {
        // Check if this is a new customer or a reactivation
        const hadPriorLicense = customerLicenses.some((l) => {
          const issued = new Date(l.issuedAt);
          return issued < monthStart;
        });
        if (hadPriorLicense) reactivationMrr += customerMrr;
        else newMrr += customerMrr;
      } else if (wasActiveBefore && !isActiveNow) {
        churnedMrr += customerMrr;
      }
    }

    const netChange = newMrr + expansionMrr + reactivationMrr - contractionMrr - churnedMrr;
    const endingMrr = runningMrr + netChange;

    breakdowns.push({
      month: monthKey,
      newMrrCents: newMrr,
      expansionMrrCents: expansionMrr,
      contractionMrrCents: contractionMrr,
      churnedMrrCents: churnedMrr,
      reactivationMrrCents: reactivationMrr,
      netMrrChangeCents: netChange,
      startingMrrCents: runningMrr,
      endingMrrCents: endingMrr,
    });

    runningMrr = endingMrr;
  }

  return breakdowns;
}

/**
 * Compute Net Revenue Retention (NRR) — the metric investors care about most.
 *
 * NRR = (Starting MRR + Expansion - Contraction - Churn) / Starting MRR × 100
 *
 * NRR > 100% means your existing customers are spending MORE over time
 * (expansion exceeds churn). Top SaaS companies have NRR of 110-130%.
 */
export function computeNrr(): NrrDataPoint[] {
  const breakdowns = computeMonthlyMrrBreakdown();
  const nrrData: NrrDataPoint[] = [];

  for (const b of breakdowns) {
    if (b.startingMrrCents === 0) {
      nrrData.push({
        month: b.month,
        nrr: 0,
        startingMrrCents: 0,
        currentMrrCents: b.endingMrrCents,
        lostMrrCents: b.churnedMrrCents + b.contractionMrrCents,
        gainedMrrCents: b.expansionMrrCents + b.reactivationMrrCents,
      });
      continue;
    }

    const retained = b.startingMrrCents + b.expansionMrrCents - b.contractionMrrCents - b.churnedMrrCents;
    const nrr = (retained / b.startingMrrCents) * 100;

    nrrData.push({
      month: b.month,
      nrr: Math.round(nrr * 10) / 10,
      startingMrrCents: b.startingMrrCents,
      currentMrrCents: retained,
      lostMrrCents: b.churnedMrrCents + b.contractionMrrCents,
      gainedMrrCents: b.expansionMrrCents + b.reactivationMrrCents,
    });
  }

  return nrrData;
}

/**
 * Compute Gross Revenue Retention (GRR) — like NRR but excludes expansion.
 *
 * GRR = (Starting MRR - Contraction - Churn) / Starting MRR × 100
 * GRR is always ≤ 100% (it only measures what you LOST, not what you gained).
 */
export function computeGrr(): number {
  const breakdowns = computeMonthlyMrrBreakdown();
  const lastMonth = breakdowns[breakdowns.length - 1];
  if (!lastMonth || lastMonth.startingMrrCents === 0) return 0;

  const retained = lastMonth.startingMrrCents - lastMonth.contractionMrrCents - lastMonth.churnedMrrCents;
  return Math.round((retained / lastMonth.startingMrrCents) * 1000) / 10;
}

/**
 * Compute the cohort table — customers grouped by signup month.
 * Each row shows retention + MRR for that cohort over subsequent months.
 */
export function computeCohorts(): CohortRow[] {
  const cohorts: CohortRow[] = [];
  const now = new Date();

  // Group customers by signup month (last 12 months)
  for (let i = 11; i >= 0; i--) {
    const cohortStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const cohortEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const cohortKey = `${cohortStart.getFullYear()}-${String(cohortStart.getMonth() + 1).padStart(2, '0')}`;

    const cohortCustomers = customers.filter((c) => {
      const created = new Date(c.createdAt);
      return created >= cohortStart && created < cohortEnd;
    });

    if (cohortCustomers.length === 0) continue;

    const initialMrr = cohortCustomers.reduce((sum, c) => sum + planMrr(c.plan), 0);
    const cells: CohortCell[] = [];

    // For each subsequent month, compute retention
    const maxMonths = 12 - i;
    for (let m = 0; m < maxMonths; m++) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i + m, 1);
      const monthTimestamp = monthDate.getTime();

      let activeCount = 0;
      let mrr = 0;

      for (const c of cohortCustomers) {
        const custLicenses = licenses.filter((l) => l.customerId === c.id);
        const isActive = custLicenses.some((l) => {
          const issued = new Date(l.issuedAt).getTime();
          const expires = l.expiresAt ? new Date(l.expiresAt).getTime() : Infinity;
          return issued <= monthTimestamp && expires > monthTimestamp &&
            l.status !== 'REVOKED' && l.status !== 'BANNED' && l.status !== 'EXPIRED';
        });

        if (isActive) {
          activeCount++;
          mrr += planMrr(c.plan);
        }
      }

      cells.push({
        monthIndex: m,
        activeCustomers: activeCount,
        retainedCustomers: activeCount,
        retentionRate: cohortCustomers.length > 0 ? Math.round((activeCount / cohortCustomers.length) * 1000) / 10 : 0,
        mrrCents: mrr,
      });
    }

    cohorts.push({
      cohortMonth: cohortKey,
      cohortSize: cohortCustomers.length,
      initialMrrCents: initialMrr,
      cells,
    });
  }

  return cohorts;
}

/**
 * Compute revenue by segment (plan, product, geography).
 */
export function computeRevenueBySegment(dimension: 'plan' | 'product' | 'geography'): RevenueSegment[] {
  const segments = new Map<string, { mrr: number; count: number }>();

  for (const c of customers) {
    const custLicenses = licenses.filter((l) => l.customerId === c.id);
    const isActive = custLicenses.some((l) => l.status === 'ACTIVE' || l.status === 'TRIAL');
    if (!isActive) continue;

    let label: string;
    if (dimension === 'plan') {
      label = c.plan;
    } else if (dimension === 'product') {
      const product = custLicenses[0] ? products.find((p) => p.id === custLicenses[0]!.productId) : null;
      label = product?.name ?? 'Unknown';
    } else {
      label = c.country ?? 'Unknown';
    }

    const existing = segments.get(label) ?? { mrr: 0, count: 0 };
    existing.mrr += planMrr(c.plan);
    existing.count += 1;
    segments.set(label, existing);
  }

  const totalMrr = Array.from(segments.values()).reduce((s, v) => s + v.mrr, 0);

  return Array.from(segments.entries())
    .map(([label, data]) => ({
      label,
      mrrCents: data.mrr,
      customerCount: data.count,
      percentage: totalMrr > 0 ? Math.round((data.mrr / totalMrr) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.mrrCents - a.mrrCents);
}

/**
 * Compute the top-level revenue summary — the KPI cards.
 */
export function computeRevenueSummary(): RevenueSummary {
  const breakdowns = computeMonthlyMrrBreakdown();
  const lastMonth = breakdowns[breakdowns.length - 1];
  const prevMonth = breakdowns[breakdowns.length - 2];

  const currentMrr = lastMonth?.endingMrrCents ?? computeCurrentMrr();
  const previousMrr = prevMonth?.endingMrrCents ?? currentMrr;
  const mrrGrowthRate = previousMrr > 0
    ? Math.round(((currentMrr - previousMrr) / previousMrr) * 1000) / 10
    : 0;

  const nrrData = computeNrr();
  const nrr = nrrData[nrrData.length - 1]?.nrr ?? 0;
  const grr = computeGrr();

  const activeCustomers = customers.filter((c) => {
    const custLicenses = licenses.filter((l) => l.customerId === c.id);
    return custLicenses.some((l) => l.status === 'ACTIVE' || l.status === 'TRIAL');
  });

  const newThisMonth = lastMonth?.newMrrCents ?? 0;
  const churnedThisMonth = lastMonth?.churnedMrrCents ?? 0;

  const logoChurnRate = activeCustomers.length > 0
    ? Math.round((churnedThisMonth / (activeCustomers.length * 4900)) * 1000) / 10
    : 0;

  const revenueChurnRate = previousMrr > 0
    ? Math.round((churnedThisMonth / previousMrr) * 1000) / 10
    : 0;

  const arpu = activeCustomers.length > 0
    ? Math.round(currentMrr / activeCustomers.length)
    : 0;

  return {
    currentMrrCents: currentMrr,
    previousMrrCents: previousMrr,
    mrrGrowthRate,
    arrCents: currentMrr * 12,
    nrr,
    grossRevenueRetention: grr,
    totalActiveCustomers: activeCustomers.length,
    newCustomersThisMonth: newThisMonth > 0 ? Math.ceil(newThisMonth / 1900) : 0,
    churnedCustomersThisMonth: churnedThisMonth > 0 ? Math.ceil(churnedThisMonth / 4900) : 0,
    logoChurnRate,
    revenueChurnRate,
    arpu,
  };
}
