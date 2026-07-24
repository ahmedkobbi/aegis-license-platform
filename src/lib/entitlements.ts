/**
 * Usage metering + entitlement flags — data model + evaluation engine.
 *
 * Two separate but related systems (the core differentiator that turns
 * Aegis from a key generator into a real licensing platform):
 *
 * A. ENTITLEMENT FLAGS (boolean + numeric + enum)
 *    - Live, server-side feature flags scoped to: org → plan → customer → license
 *    - Hierarchical resolution: first match wins, with the source recorded
 *    - Changes take effect on next heartbeat (refreshed cert includes updated ent)
 *    - For instant propagation, SDK can poll /v1/entitlements/flags (1KB, cacheable)
 *
 * B. USAGE METERING
 *    - Append-only UsageEvent table (customerId, feature, quantity, timestamp)
 *    - Periodic rollup job aggregates into UsageRollup (per customer × feature × period)
 *    - Enforcement: SDK reports usage → server checks against limit → 200 or 429
 *    - Soft limits (warn at 80%) vs hard limits (block at 100%)
 *    - Reset period: monthly (default), daily, or custom
 *
 * Per master spec §8.2: "Policies define: ... an `entitlements` JSON blob
 * (feature flags + numeric limits)." This module makes that blob dynamic.
 */

// ── Types ──────────────────────────────────────────────────────────────

export type FlagType = 'BOOLEAN' | 'NUMERIC' | 'ENUM';
export type EntitlementScope = 'ORG' | 'PLAN' | 'CUSTOMER' | 'LICENSE';
export type UsagePeriod = 'DAILY' | 'MONTHLY' | 'YEARLY' | 'NEVER';

export interface FeatureFlag {
  id: string;
  key: string; // e.g., "pro-export", "max-projects", "priority-tier"
  label: string; // "Pro Export"
  type: FlagType;
  defaultValue: boolean | number | string;
  description: string;
  // For NUMERIC flags: is this a metered limit (counted against usage) or a static cap?
  metered: boolean;
  // For metered flags: the reset period.
  resetPeriod?: UsagePeriod;
  // Soft-limit thresholds (percentage of limit) — trigger warnings, not blocks.
  softLimitThresholds?: number[]; // e.g., [80, 90] → warn at 80% and 90%
  createdAt: string;
  updatedAt: string;
}

export interface EntitlementOverride {
  id: string;
  scope: EntitlementScope;
  scopeId: string; // org_id | plan_id | customer_id | license_id
  flagKey: string;
  value: boolean | number | string;
  reason: string; // "sales_override", "beta_access", "churn_prevention"
  createdAt: string;
  createdBy: string;
}

export interface UsageEvent {
  id: string;
  customerId: string;
  licenseId: string | null;
  feature: string; // flag key
  quantity: number;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

export interface UsageRollup {
  id: string;
  customerId: string;
  feature: string;
  periodStart: string;
  periodEnd: string;
  totalQuantity: number;
  limitQuantity: number | null; // null = unlimited
  percentage: number | null; // null = no limit
  // Approaching-limit state (computed from softLimitThresholds).
  state: 'normal' | 'approaching' | 'warning' | 'exceeded';
}

export interface EntitlementEvaluation {
  flagKey: string;
  value: boolean | number | string;
  source: EntitlementScope; // which scope provided the value
  sourceId: string;
  reason: string | null; // override reason, or "default" if no override
  // For metered flags: current usage in this period.
  usage?: {
    current: number;
    limit: number | null;
    percentage: number | null;
    state: 'normal' | 'approaching' | 'warning' | 'exceeded';
  };
}

// ── Mock data ──────────────────────────────────────────────────────────

export const featureFlags: FeatureFlag[] = [
  {
    id: 'flag_pro_export',
    key: 'pro-export',
    label: 'Pro Export',
    type: 'BOOLEAN',
    defaultValue: false,
    description: 'Enable high-fidelity export to PDF, SVG, and PNG. The headline Pro feature.',
    metered: false,
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-06-15T00:00:00Z',
  },
  {
    id: 'flag_priority_sync',
    key: 'priority-sync',
    label: 'Priority Cloud Sync',
    type: 'BOOLEAN',
    defaultValue: false,
    description: 'Sync conflicts resolve in favor of this customer. 5x faster sync queue.',
    metered: false,
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-04-20T00:00:00Z',
  },
  {
    id: 'flag_max_projects',
    key: 'max-projects',
    label: 'Max Projects',
    type: 'NUMERIC',
    defaultValue: 3,
    description: 'Maximum number of projects the customer can create.',
    metered: false,
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-05-10T00:00:00Z',
  },
  {
    id: 'flag_api_calls',
    key: 'api-calls',
    label: 'API Calls',
    type: 'NUMERIC',
    defaultValue: 10000,
    description: 'API calls per month. Metered — every call counts against this limit.',
    metered: true,
    resetPeriod: 'MONTHLY',
    softLimitThresholds: [80, 90],
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-07-01T00:00:00Z',
  },
  {
    id: 'flag_exports',
    key: 'exports',
    label: 'Monthly Exports',
    type: 'NUMERIC',
    defaultValue: 100,
    description: 'Number of exports per month. Metered.',
    metered: true,
    resetPeriod: 'MONTHLY',
    softLimitThresholds: [80, 95],
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
  },
  {
    id: 'flag_team_lib',
    key: 'team-lib',
    label: 'Team Library',
    type: 'BOOLEAN',
    defaultValue: false,
    description: 'Shared team asset library with role-based access control.',
    metered: false,
    createdAt: '2025-10-15T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  },
  {
    id: 'flag_priority_tier',
    key: 'priority-tier',
    label: 'Support Priority Tier',
    type: 'ENUM',
    defaultValue: 'standard',
    description: 'Support tier: standard, priority, or dedicated. Affects SLA + queue position.',
    metered: false,
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-02-15T00:00:00Z',
  },
  {
    id: 'flag_storage_gb',
    key: 'storage-gb',
    label: 'Cloud Storage (GB)',
    type: 'NUMERIC',
    defaultValue: 5,
    description: 'Cloud storage in GB. Metered against uploaded asset size.',
    metered: true,
    resetPeriod: 'NEVER', // cumulative, never resets
    softLimitThresholds: [85, 95],
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-06-20T00:00:00Z',
  },
];

// Plan-level defaults — every customer on this plan inherits these.
const PLAN_DEFAULTS: Record<string, Record<string, boolean | number | string>> = {
  starter: {
    'pro-export': false,
    'priority-sync': false,
    'max-projects': 3,
    'api-calls': 1000,
    'exports': 50,
    'team-lib': false,
    'priority-tier': 'standard',
    'storage-gb': 2,
  },
  pro: {
    'pro-export': true,
    'priority-sync': true,
    'max-projects': 50,
    'api-calls': 10000,
    'exports': 100,
    'team-lib': true,
    'priority-tier': 'priority',
    'storage-gb': 25,
  },
  enterprise: {
    'pro-export': true,
    'priority-sync': true,
    'max-projects': 999999, // effectively unlimited
    'api-calls': 1000000,
    'exports': 10000,
    'team-lib': true,
    'priority-tier': 'dedicated',
    'storage-gb': 500,
  },
};

// Seed plan-level overrides from PLAN_DEFAULTS.
export const entitlementOverrides: EntitlementOverride[] = Object.entries(PLAN_DEFAULTS).flatMap(
  ([plan, flags]) =>
    Object.entries(flags).map(([flagKey, value]) => ({
      id: `ent_plan_${plan}_${flagKey}`,
      scope: 'PLAN' as const,
      scopeId: `plan_${plan}`,
      flagKey,
      value,
      reason: `plan_default_${plan}`,
      createdAt: '2025-09-01T00:00:00Z',
      createdBy: 'system',
    }))
);

// Customer-level overrides — sales deals, beta access, churn prevention.
entitlementOverrides.push(
  { id: 'ent_cus_001_pro_export', scope: 'CUSTOMER', scopeId: 'cus_001', flagKey: 'api-calls', value: 50000, reason: 'enterprise_upsell_negotiation', createdAt: '2026-06-01T00:00:00Z', createdBy: 'Avery Chen' },
  { id: 'ent_cus_001_priority', scope: 'CUSTOMER', scopeId: 'cus_001', flagKey: 'priority-tier', value: 'dedicated', reason: 'key_account', createdAt: '2026-05-15T00:00:00Z', createdBy: 'Avery Chen' },
  { id: 'ent_cus_005_beta', scope: 'CUSTOMER', scopeId: 'cus_005', flagKey: 'team-lib', value: true, reason: 'beta_access', createdAt: '2026-06-10T00:00:00Z', createdBy: 'Priya Subramanian' },
  { id: 'ent_cus_008_storage', scope: 'CUSTOMER', scopeId: 'cus_008', flagKey: 'storage-gb', value: 1000, reason: 'perpetual_customer_request', createdAt: '2026-04-01T00:00:00Z', createdBy: 'Avery Chen' },
  { id: 'ent_cus_003_banned', scope: 'CUSTOMER', scopeId: 'cus_003', flagKey: 'pro-export', value: false, reason: 'banned_for_tamper', createdAt: '2026-07-10T00:00:00Z', createdBy: 'Priya Subramanian' },
  { id: 'ent_lic_014_extended', scope: 'LICENSE', scopeId: 'lic_014', flagKey: 'max-projects', value: 100, reason: 'sales_override_30day', createdAt: '2026-07-15T00:00:00Z', createdBy: 'Marcus Webb' },
);

// ── Usage events (synthetic but deterministic) ─────────────────────────

function generateUsageEvents(): UsageEvent[] {
  const events: UsageEvent[] = [];
  const now = Date.now();
  const day = 86_400_000;
  // Generate ~30 days of usage for 5 active customers across 3 metered features.
  const activeCustomers = [
    { id: 'cus_001', licenseId: 'lic_001', baseApi: 320, baseExports: 4, baseStorage: 0.05 },
    { id: 'cus_002', licenseId: 'lic_006', baseApi: 80, baseExports: 1, baseStorage: 0.02 },
    { id: 'cus_005', licenseId: 'lic_004', baseApi: 450, baseExports: 6, baseStorage: 0.08 },
    { id: 'cus_008', licenseId: 'lic_003', baseApi: 1200, baseExports: 12, baseStorage: 0.15 },
    { id: 'cus_011', licenseId: 'lic_005', baseApi: 600, baseExports: 8, baseStorage: 0.10 },
  ];

  for (const c of activeCustomers) {
    for (let d = 29; d >= 0; d--) {
      const timestamp = new Date(now - d * day).toISOString();
      const dayVariance = 0.6 + Math.random() * 0.8;
      events.push({
        id: `uev_${c.id}_api_${d}`,
        customerId: c.id,
        licenseId: c.licenseId,
        feature: 'api-calls',
        quantity: Math.round(c.baseApi * dayVariance),
        metadata: { source: 'sdk_auto_report' },
        timestamp,
      });
      if (Math.random() > 0.3) {
        events.push({
          id: `uev_${c.id}_exp_${d}`,
          customerId: c.id,
          licenseId: c.licenseId,
          feature: 'exports',
          quantity: Math.round(c.baseExports * dayVariance),
          metadata: null,
          timestamp,
        });
      }
    }
    // Storage is cumulative — one event per upload.
    events.push({
      id: `uev_${c.id}_stor`,
      customerId: c.id,
      licenseId: c.licenseId,
      feature: 'storage-gb',
      quantity: Math.round(c.baseStorage * 30 * 10) / 10,
      metadata: { cumulative: true },
      timestamp: new Date(now - day).toISOString(),
    });
  }
  return events;
}

export const usageEvents: UsageEvent[] = generateUsageEvents();

// ── Evaluation engine ──────────────────────────────────────────────────

/**
 * Resolve a single flag for a customer+license context.
 * Walks the hierarchy: LICENSE → CUSTOMER → PLAN → ORG(default).
 * First match wins; the source + reason are recorded.
 */
export function evaluateEntitlement(
  flagKey: string,
  context: { orgId: string; planId: string; customerId: string; licenseId?: string },
): EntitlementEvaluation {
  const flag = featureFlags.find((f) => f.key === flagKey);
  if (!flag) {
    throw new Error(`Unknown flag: ${flagKey}`);
  }

  // Walk the hierarchy from most-specific to least-specific.
  const scopes: { scope: EntitlementScope; scopeId: string }[] = [
    { scope: 'LICENSE', scopeId: context.licenseId ?? '' },
    { scope: 'CUSTOMER', scopeId: context.customerId },
    { scope: 'PLAN', scopeId: context.planId },
    { scope: 'ORG', scopeId: context.orgId },
  ];

  for (const { scope, scopeId } of scopes) {
    if (!scopeId) continue;
    const override = entitlementOverrides.find(
      (o) => o.scope === scope && o.scopeId === scopeId && o.flagKey === flagKey,
    );
    if (override) {
      const evaluation: EntitlementEvaluation = {
        flagKey,
        value: override.value,
        source: scope,
        sourceId: scopeId,
        reason: override.reason,
      };
      // For metered flags, attach current usage.
      if (flag.metered) {
        evaluation.usage = computeUsage(context.customerId, flagKey);
      }
      return evaluation;
    }
  }

  // No override found — use the flag's default value.
  const evaluation: EntitlementEvaluation = {
    flagKey,
    value: flag.defaultValue,
    source: 'ORG',
    sourceId: context.orgId,
    reason: 'default',
  };
  if (flag.metered) {
    evaluation.usage = computeUsage(context.customerId, flagKey);
  }
  return evaluation;
}

/**
 * Evaluate ALL flags for a context. Returns a map of flagKey → evaluation.
 * This is what the SDK calls on activation + heartbeat to get the full
 * entitlement picture.
 */
export function evaluateAllEntitlements(
  context: { orgId: string; planId: string; customerId: string; licenseId?: string },
): EntitlementEvaluation[] {
  return featureFlags.map((f) => evaluateEntitlement(f.key, context));
}

/**
 * Compute current-period usage for a customer × feature.
 * Returns current total, the limit (from entitlement), percentage, and state.
 */
export function computeUsage(
  customerId: string,
  flagKey: string,
): { current: number; limit: number | null; percentage: number | null; state: 'normal' | 'approaching' | 'warning' | 'exceeded' } {
  const flag = featureFlags.find((f) => f.key === flagKey);
  if (!flag || !flag.metered) {
    return { current: 0, limit: null, percentage: null, state: 'normal' };
  }

  // Compute the period start based on resetPeriod.
  const now = Date.now();
  let periodStart: number;
  if (flag.resetPeriod === 'MONTHLY') {
    periodStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  } else if (flag.resetPeriod === 'DAILY') {
    periodStart = new Date(new Date().toISOString().slice(0, 10)).getTime();
  } else if (flag.resetPeriod === 'YEARLY') {
    periodStart = new Date(new Date().getFullYear(), 0, 1).getTime();
  } else {
    // NEVER (cumulative) — all events count.
    periodStart = 0;
  }

  const current = usageEvents
    .filter((e) => e.customerId === customerId && e.feature === flagKey && new Date(e.timestamp).getTime() >= periodStart)
    .reduce((sum, e) => sum + e.quantity, 0);

  // Resolve the limit from the hierarchy.
  const customer = customerId;
  const limit = resolveLimit(flagKey, customer);

  const percentage = limit !== null ? (current / limit) * 100 : null;

  let state: 'normal' | 'approaching' | 'warning' | 'exceeded' = 'normal';
  if (percentage !== null) {
    if (percentage >= 100) state = 'exceeded';
    else if (flag.softLimitThresholds?.includes(90) && percentage >= 90) state = 'warning';
    else if (flag.softLimitThresholds?.includes(80) && percentage >= 80) state = 'approaching';
  }

  return { current, limit, percentage, state };
}

function resolveLimit(flagKey: string, customerId: string): number | null {
  const flag = featureFlags.find((f) => f.key === flagKey);
  if (!flag || !flag.metered) return null;

  // Check customer override first.
  const customerOverride = entitlementOverrides.find(
    (o) => o.scope === 'CUSTOMER' && o.scopeId === customerId && o.flagKey === flagKey,
  );
  if (customerOverride && typeof customerOverride.value === 'number') {
    return customerOverride.value;
  }

  // Fall back to default.
  return typeof flag.defaultValue === 'number' ? flag.defaultValue : null;
}

// ── Rollups (computed on demand, cached by BullMQ in production) ───────

export function computeRollups(): UsageRollup[] {
  const rollups: UsageRollup[] = [];
  const customerIds = Array.from(new Set(usageEvents.map((e) => e.customerId)));

  for (const customerId of customerIds) {
    const meteredFlags = featureFlags.filter((f) => f.metered);
    for (const flag of meteredFlags) {
      const usage = computeUsage(customerId, flag.key);
      const now = new Date();
      let periodStart: string;
      let periodEnd: string;
      if (flag.resetPeriod === 'MONTHLY') {
        periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();
      } else if (flag.resetPeriod === 'DAILY') {
        periodStart = new Date(now.toISOString().slice(0, 10)).toISOString();
        periodEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).toISOString();
      } else {
        periodStart = new Date(0).toISOString();
        periodEnd = now.toISOString();
      }
      rollups.push({
        id: `roll_${customerId}_${flag.key}_${periodStart.slice(0, 7)}`,
        customerId,
        feature: flag.key,
        periodStart,
        periodEnd,
        totalQuantity: usage.current,
        limitQuantity: usage.limit,
        percentage: usage.percentage !== null ? Math.round(usage.percentage * 10) / 10 : null,
        state: usage.state,
      });
    }
  }
  return rollups;
}

// ── Helper lookups ─────────────────────────────────────────────────────

// ── DB-backed customer lookup (replaces mock-data import) ──────────────
// This function is async — callers must await it. For the synchronous
// getApproachingLimitCustomers below, we use a fallback name lookup.

export async function getCustomerById(customerId: string): Promise<{ id: string; name: string | null; email: string } | null> {
  // Lazy import to avoid circular dependency
  const { db } = await import('./db');
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, name: true, email: true },
  });
  return customer;
}

export function flagByKey(key: string): FeatureFlag | undefined {
  return featureFlags.find((f) => f.key === key);
}

export function flagById(id: string): FeatureFlag | undefined {
  return featureFlags.find((f) => f.id === id);
}

export function overridesForScope(scope: EntitlementScope, scopeId: string): EntitlementOverride[] {
  return entitlementOverrides.filter((o) => o.scope === scope && o.scopeId === scopeId);
}

export function overridesForFlag(flagKey: string): EntitlementOverride[] {
  return entitlementOverrides.filter((o) => o.flagKey === flagKey);
}

export function usageForCustomer(customerId: string): UsageEvent[] {
  return usageEvents.filter((e) => e.customerId === customerId);
}

export function usageForFeature(feature: string): UsageEvent[] {
  return usageEvents.filter((e) => e.feature === feature);
}

/**
 * Get customers approaching or exceeding their limits — for the dashboard alert panel.
 */
export function getApproachingLimitCustomers(): { customer: { id: string; name: string }; flag: FeatureFlag; rollup: UsageRollup }[] {
  const rollups = computeRollups();
  const result: { customer: { id: string; name: string }; flag: FeatureFlag; rollup: UsageRollup }[] = [];
  for (const rollup of rollups) {
    if (rollup.state === 'normal') continue;
    const flag = flagByKey(rollup.feature);
    if (!flag) continue;
    // We don't have a sync DB lookup — use the customer ID as the name fallback.
    // The caller can enrich with real names via getCustomerById() if needed.
    result.push({
      customer: { id: rollup.customerId, name: rollup.customerId },
      flag,
      rollup,
    });
  }
  return result.sort((a, b) => (b.rollup.percentage ?? 0) - (a.rollup.percentage ?? 0));
}
