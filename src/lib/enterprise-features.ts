/**
 * Enterprise features data model — SSO/SCIM, RBAC views, usage pricing,
 * coupons, ZTNA, NLQ, and AI support auto-responder.
 *
 * All in one module for efficiency — each feature's types + mock data +
 * computation logic grouped together.
 */

// ═══════════════════════════════════════════════════════════════════════
// #1 SAML SSO + SCIM Provisioning
// ═══════════════════════════════════════════════════════════════════════

export interface SSOConfig {
  organizationId: string;
  enabled: boolean;
  idpType: 'okta' | 'azure-ad' | 'google' | 'onelogin' | 'custom';
  idpMetadataUrl: string;
  idpEntityId: string;
  spEntityId: string;
  acsUrl: string;
  certificateFingerprint: string;
  scimEnabled: boolean;
  scimEndpoint: string;
  scimBearerToken: string;
  jitProvisioning: boolean;
  groupMappings: { idpGroup: string; aegisRole: string }[];
  lastSyncAt: string | null;
  provisionedUsers: number;
}

export const ssoConfigs: SSOConfig[] = [
  {
    organizationId: 'org_aegis_demo',
    enabled: true,
    idpType: 'okta',
    idpMetadataUrl: 'https://aegis-demo.okta.com/app/exk123456789/sso/saml/metadata',
    idpEntityId: 'http://www.okta.com/exk123456789',
    spEntityId: 'https://api.aegis-demo.io/saml/sp',
    acsUrl: 'https://api.aegis-demo.io/saml/acs',
    certificateFingerprint: 'AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12',
    scimEnabled: true,
    scimEndpoint: 'https://api.aegis-demo.io/scim/v2',
    scimBearerToken: '••••••••••••••••',
    jitProvisioning: true,
    groupMappings: [
      { idpGroup: 'Aegis-Admins', aegisRole: 'ADMIN' },
      { idpGroup: 'Aegis-Billing', aegisRole: 'BILLING' },
      { idpGroup: 'Aegis-Support', aegisRole: 'SUPPORT' },
      { idpGroup: 'Aegis-Readonly', aegisRole: 'READONLY' },
    ],
    lastSyncAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    provisionedUsers: 47,
  },
];

// ═══════════════════════════════════════════════════════════════════════
// #3 Role-Based Dashboard Views
// ═══════════════════════════════════════════════════════════════════════

export interface RoleViewConfig {
  role: string;
  label: string;
  visibleNav: string[];
  defaultView: string;
  description: string;
}

export const roleViewConfigs: RoleViewConfig[] = [
  {
    role: 'OWNER', label: 'Owner',
    visibleNav: ['overview', 'revenue', 'intelligence', 'licenses', 'lifecycle', 'dunning', 'customers', 'machines', 'audit', 'wallet', 'usage', 'entitlements', 'sessions', 'support', 'settings'],
    defaultView: 'overview',
    description: 'Full access to everything',
  },
  {
    role: 'ADMIN', label: 'Admin',
    visibleNav: ['overview', 'revenue', 'intelligence', 'licenses', 'lifecycle', 'customers', 'machines', 'audit', 'usage', 'entitlements', 'support', 'settings'],
    defaultView: 'overview',
    description: 'Everything except billing management',
  },
  {
    role: 'BILLING', label: 'Billing',
    visibleNav: ['overview', 'revenue', 'dunning', 'wallet', 'customers', 'audit'],
    defaultView: 'revenue',
    description: 'Revenue, wallet, dunning, and customers',
  },
  {
    role: 'SUPPORT', label: 'Support',
    visibleNav: ['overview', 'licenses', 'customers', 'machines', 'support', 'audit'],
    defaultView: 'support',
    description: 'Licenses, customers, machines, tickets',
  },
  {
    role: 'READONLY', label: 'Read-Only',
    visibleNav: ['overview', 'revenue', 'licenses', 'customers', 'machines', 'audit'],
    defaultView: 'overview',
    description: 'View everything, change nothing',
  },
];

// ═══════════════════════════════════════════════════════════════════════
// #7 Usage-Based Pricing Engine
// ═══════════════════════════════════════════════════════════════════════

export type PricingModel = 'flat' | 'metered' | 'hybrid';

export interface MeteredPricingRule {
  id: string;
  feature: string;
  includedQuantity: number;
  unitPriceCents: number;
  unitLabel: string;
}

export interface PricingModelConfig {
  policyId: string;
  model: PricingModel;
  basePriceCents: number;
  meteredRules: MeteredPricingRule[];
}

export const pricingModels: PricingModelConfig[] = [
  {
    policyId: 'pol_atlas_pro',
    model: 'hybrid',
    basePriceCents: 4900,
    meteredRules: [
      { id: 'mr_001', feature: 'api-calls', includedQuantity: 10000, unitPriceCents: 1, unitLabel: 'per 1,000 calls' },
      { id: 'mr_002', feature: 'exports', includedQuantity: 100, unitPriceCents: 50, unitLabel: 'per export' },
      { id: 'mr_003', feature: 'storage-gb', includedQuantity: 25, unitPriceCents: 10, unitLabel: 'per GB/month' },
    ],
  },
  {
    policyId: 'pol_atlas_trial',
    model: 'flat',
    basePriceCents: 0,
    meteredRules: [],
  },
  {
    policyId: 'pol_orbit_team',
    model: 'metered',
    basePriceCents: 0,
    meteredRules: [
      { id: 'mr_004', feature: 'api-calls', includedQuantity: 0, unitPriceCents: 2, unitLabel: 'per 1,000 calls' },
      { id: 'mr_005', feature: 'storage-gb', includedQuantity: 0, unitPriceCents: 15, unitLabel: 'per GB/month' },
    ],
  },
];

export function computeUsageCost(customerId: string, policyId: string): {
  baseCostCents: number;
  meteredCostCents: number;
  totalCostCents: number;
  lineItems: { feature: string; included: number; used: number; overage: number; unitPriceCents: number; costCents: number }[];
  projectedMonthlyCostCents: number;
} {
  const model = pricingModels.find((m) => m.policyId === policyId);
  if (!model) return { baseCostCents: 0, meteredCostCents: 0, totalCostCents: 0, lineItems: [], projectedMonthlyCostCents: 0 };

  // In production: import computeUsage from entitlements
  // For now: use mock values
  const mockUsage: Record<string, number> = { 'api-calls': 8420, 'exports': 65, 'storage-gb': 18.5 };

  const lineItems = model.meteredRules.map((rule) => {
    const used = mockUsage[rule.feature] ?? 0;
    const overage = Math.max(0, used - rule.includedQuantity);
    const costCents = Math.round(overage * rule.unitPriceCents);
    return {
      feature: rule.feature,
      included: rule.includedQuantity,
      used,
      overage,
      unitPriceCents: rule.unitPriceCents,
      costCents,
    };
  });

  const meteredCost = lineItems.reduce((s, li) => s + li.costCents, 0);
  const total = model.basePriceCents + meteredCost;

  // Project: if we're 22 days into the month, extrapolate
  const dayOfMonth = new Date().getDate();
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const projection = model.model === 'flat' ? model.basePriceCents : Math.round((total / dayOfMonth) * daysInMonth);

  return {
    baseCostCents: model.basePriceCents,
    meteredCostCents: meteredCost,
    totalCostCents: total,
    lineItems,
    projectedMonthlyCostCents: projection,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// #8 Coupon + Promo Code System
// ═══════════════════════════════════════════════════════════════════════

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed' | 'free_months';
  value: number;
  duration: 'once' | 'repeating' | 'forever';
  durationMonths: number | null;
  maxRedemptions: number | null;
  redemptionsCount: number;
  expiresAt: string | null;
  validPlans: string[];
  newCustomersOnly: boolean;
  affiliate: string | null;
  commissionPct: number | null;
  createdAt: string;
  active: boolean;
}

export const coupons: Coupon[] = [
  { id: 'cpn_001', code: 'LAUNCH50', type: 'percentage', value: 50, duration: 'repeating', durationMonths: 3, maxRedemptions: 1000, redemptionsCount: 347, expiresAt: '2026-09-30T23:59:59Z', validPlans: ['pro', 'enterprise'], newCustomersOnly: true, affiliate: null, commissionPct: null, createdAt: '2026-06-01T00:00:00Z', active: true },
  { id: 'cpn_002', code: 'BLACKFRIDAY', type: 'percentage', value: 70, duration: 'once', durationMonths: null, maxRedemptions: 500, redemptionsCount: 412, expiresAt: '2026-12-01T23:59:59Z', validPlans: ['starter', 'pro', 'enterprise'], newCustomersOnly: true, affiliate: null, commissionPct: null, createdAt: '2026-11-01T00:00:00Z', active: true },
  { id: 'cpn_003', code: 'PARTNER20', type: 'percentage', value: 20, duration: 'forever', durationMonths: null, maxRedemptions: null, redemptionsCount: 89, expiresAt: null, validPlans: ['pro', 'enterprise'], newCustomersOnly: false, affiliate: 'ACME Resellers', commissionPct: 10, createdAt: '2026-03-15T00:00:00Z', active: true },
  { id: 'cpn_004', code: 'FREE30', type: 'free_months', value: 1, duration: 'once', durationMonths: null, maxRedemptions: 200, redemptionsCount: 156, expiresAt: '2026-08-31T23:59:59Z', validPlans: ['starter', 'pro'], newCustomersOnly: true, affiliate: null, commissionPct: null, createdAt: '2026-07-01T00:00:00Z', active: true },
  { id: 'cpn_005', code: 'SAVE25', type: 'fixed', value: 2500, duration: 'once', durationMonths: null, maxRedemptions: null, redemptionsCount: 23, expiresAt: null, validPlans: ['pro'], newCustomersOnly: false, affiliate: null, commissionPct: null, createdAt: '2026-05-10T00:00:00Z', active: false },
];

// ═══════════════════════════════════════════════════════════════════════
// #9 Certificate Pinning + SDK Tamper Sealing
// ═══════════════════════════════════════════════════════════════════════

export interface SDKIntegrityConfig {
  sdkVersion: string;
  pinnedTlsCerts: string[];
  expectedCodeHash: string;
  antiDebugEnabled: boolean;
  antiVmEnabled: boolean;
  obfuscationEnabled: boolean;
  failClosed: boolean;
  knownDebuggerProcesses: string[];
  knownVmSignatures: string[];
  allowedVmFingerprints: string[];
}

export const sdkIntegrityConfig: SDKIntegrityConfig = {
  sdkVersion: '1.2.0',
  pinnedTlsCerts: ['sha256/abc123def456...', 'sha256/789ghi012jkl...'],
  expectedCodeHash: 'sha256:4b7c8a9d2e5f1a3b6c8d2e9f1a4b7c3e6a9d2f5b8c1e4a7d3',
  antiDebugEnabled: true,
  antiVmEnabled: true,
  obfuscationEnabled: true,
  failClosed: true,
  knownDebuggerProcesses: ['x64dbg.exe', 'cheatengine-x86_64.exe', 'ida.exe', 'ida64.exe', 'lldb', 'gdb', 'windbg.exe', 'ollydbg.exe'],
  knownVmSignatures: ['VMware', 'VirtualBox', 'QEMU', 'Parallels'],
  allowedVmFingerprints: ['sha256:developer_machine_1'],
};

// ═══════════════════════════════════════════════════════════════════════
// #10 Zero-Trust Network Access (ZTNA)
// ═══════════════════════════════════════════════════════════════════════

export interface ZTNAConfig {
  enabled: boolean;
  deviceCertRequired: boolean;
  postureChecks: {
    diskEncryption: boolean;
    osUpdated: boolean;
    avRunning: boolean;
    firewallEnabled: boolean;
  };
  stepUpAuthActions: string[];
  sessionTimeoutMinutes: Record<string, number>;
  adminIpAllowList: string[];
  geoAnomalyDetection: boolean;
  lastVerifiedDevices: {
    deviceId: string;
    deviceName: string;
    user: string;
    postureScore: number;
    lastVerifiedAt: string;
    trusted: boolean;
  }[];
}

export const ztnaConfig: ZTNAConfig = {
  enabled: true,
  deviceCertRequired: true,
  postureChecks: { diskEncryption: true, osUpdated: true, avRunning: true, firewallEnabled: true },
  stepUpAuthActions: ['machine.wipe', 'apikey.create', 'wallet.refund', 'customer.impersonate', 'license.revoke'],
  sessionTimeoutMinutes: { OWNER: 15, ADMIN: 15, BILLING: 60, SUPPORT: 120, READONLY: 240 },
  adminIpAllowList: ['203.0.113.0/24', '198.51.100.0/24'],
  geoAnomalyDetection: true,
  lastVerifiedDevices: [
    { deviceId: 'dev_001', deviceName: 'Avery MacBook Pro', user: 'Avery Chen', postureScore: 95, lastVerifiedAt: new Date().toISOString(), trusted: true },
    { deviceId: 'dev_002', deviceName: 'Priya Workstation', user: 'Priya Subramanian', postureScore: 88, lastVerifiedAt: new Date(Date.now() - 3600_000).toISOString(), trusted: true },
    { deviceId: 'dev_003', deviceName: 'Marcus Laptop', user: 'Marcus Webb', postureScore: 62, lastVerifiedAt: new Date(Date.now() - 7200_000).toISOString(), trusted: false },
  ],
};

// ═══════════════════════════════════════════════════════════════════════
// #11 Natural Language Query (NLQ)
// ═══════════════════════════════════════════════════════════════════════

export interface NLQResult {
  query: string;
  interpreted: string;
  action: { type: string; params: Record<string, unknown> };
  response: string;
  confidence: number;
}

export function processNLQ(query: string): NLQResult {
  const lower = query.toLowerCase().trim();

  // Pattern matching — in production: LLM-powered
  if (lower.includes('mrr') || lower.includes('revenue')) {
    return {
      query,
      interpreted: 'Show revenue summary',
      action: { type: 'navigate', params: { view: 'revenue' } },
      response: 'Opening the Revenue Intelligence dashboard...',
      confidence: 0.92,
    };
  }
  if (lower.includes('churn') || lower.includes('at risk')) {
    return {
      query,
      interpreted: 'Show churn predictions',
      action: { type: 'navigate', params: { view: 'intelligence', tab: 'churn' } },
      response: 'Opening Customer Intelligence → Churn Prediction...',
      confidence: 0.89,
    };
  }
  if (lower.includes('health')) {
    return {
      query,
      interpreted: 'Show health scores',
      action: { type: 'navigate', params: { view: 'intelligence', tab: 'health' } },
      response: 'Opening Customer Intelligence → Health Scores...',
      confidence: 0.87,
    };
  }
  if (lower.includes('license') && (lower.includes('expir') || lower.includes('ending'))) {
    return {
      query,
      interpreted: 'Show licenses expiring soon',
      action: { type: 'navigate', params: { view: 'licenses', filter: 'EXPIRED' } },
      response: 'Opening Licenses filtered by expiring status...',
      confidence: 0.85,
    };
  }
  if (lower.includes('machine') && (lower.includes('lock') || lower.includes('wipe') || lower.includes('tamper'))) {
    return {
      query,
      interpreted: 'Show machines with tamper signals',
      action: { type: 'navigate', params: { view: 'machines', filter: 'LOCKED' } },
      response: 'Opening Machines filtered by lock/wipe state...',
      confidence: 0.83,
    };
  }
  if (lower.includes('wallet') || lower.includes('balance') || lower.includes('deposit')) {
    return {
      query,
      interpreted: 'Show wallet and transactions',
      action: { type: 'navigate', params: { view: 'wallet' } },
      response: 'Opening Wallet & Billing...',
      confidence: 0.88,
    };
  }
  if (lower.includes('support') || lower.includes('ticket')) {
    return {
      query,
      interpreted: 'Show support tickets',
      action: { type: 'navigate', params: { view: 'support' } },
      response: 'Opening Support inbox...',
      confidence: 0.86,
    };
  }
  if (lower.includes('audit') || lower.includes('log')) {
    return {
      query,
      interpreted: 'Show audit log',
      action: { type: 'navigate', params: { view: 'audit' } },
      response: 'Opening Audit Log...',
      confidence: 0.84,
    };
  }
  if (lower.includes('setting') || lower.includes('config')) {
    return {
      query,
      interpreted: 'Show settings',
      action: { type: 'navigate', params: { view: 'settings' } },
      response: 'Opening Settings...',
      confidence: 0.82,
    };
  }
  return {
    query,
    interpreted: 'Unknown query',
    action: { type: 'none', params: {} },
    response: 'I could not understand that query. Try: "show MRR", "which customers are at risk of churning?", "licenses expiring this month"',
    confidence: 0.3,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// #12 AI Support Auto-Responder
// ═══════════════════════════════════════════════════════════════════════

export interface AutoResponse {
  ticketId: string;
  subject: string;
  category: 'billing' | 'activation' | 'technical' | 'feature_request' | 'other';
  sentiment: 'positive' | 'neutral' | 'frustrated' | 'angry';
  confidence: number;
  autoResponse: string | null;
  suggestedResponse: string;
  escalateToHuman: boolean;
  reason: string;
}

export function generateAutoResponse(ticket: { id: string; subject: string; messages: { from: string; body: string }[] }): AutoResponse {
  const body = ticket.messages[0]?.body ?? '';
  const lower = body.toLowerCase();

  // Classification
  let category: AutoResponse['category'] = 'other';
  if (lower.includes('expire') || lower.includes('renew') || lower.includes('license')) category = 'activation';
  else if (lower.includes('pay') || lower.includes('charge') || lower.includes('invoice') || lower.includes('refund')) category = 'billing';
  else if (lower.includes('error') || lower.includes('crash') || lower.includes('bug') || lower.includes('not working')) category = 'technical';
  else if (lower.includes('feature') || lower.includes('request') || lower.includes('would be nice')) category = 'feature_request';

  // Sentiment analysis
  let sentiment: AutoResponse['sentiment'] = 'neutral';
  if (lower.includes('angry') || lower.includes('furious') || lower.includes('unacceptable') || lower.includes('lawsuit')) sentiment = 'angry';
  else if (lower.includes('frustrated') || lower.includes('disappointed') || lower.includes('again') || lower.includes('still not')) sentiment = 'frustrated';
  else if (lower.includes('love') || lower.includes('great') || lower.includes('thank')) sentiment = 'positive';

  // Auto-response generation
  const escalate = sentiment === 'angry' || sentiment === 'frustrated';
  let autoResponse: string | null = null;
  let suggestedResponse = '';

  if (category === 'activation' && !escalate) {
    autoResponse = `Hi there! Your license can be renewed from the customer portal at https://portal.aegis-demo.io. Navigate to "My Licenses" → click "Renew" next to your license. If you're seeing an error, try re-activating: open the desktop app → Settings → License → Activate, and enter your license key.`;
    suggestedResponse = autoResponse;
  } else if (category === 'billing' && !escalate) {
    autoResponse = `Hi! You can manage your payment method and view invoices from the Stripe Customer Portal: https://portal.aegis-demo.io → Settings → "Manage Subscription". For refunds, please describe what happened and our billing team will review within 48 hours.`;
    suggestedResponse = autoResponse;
  } else if (category === 'technical' && !escalate) {
    suggestedResponse = `Thank you for reporting this. Could you share: (1) your OS version, (2) the app version (found in Help → About), and (3) a screenshot of the error? This will help us diagnose the issue faster.`;
  } else if (escalate) {
    suggestedResponse = `I understand your frustration, and I want to make this right. I'm escalating your ticket to a senior support agent who will personally handle your case. You'll hear from us within 2 hours.`;
  } else {
    suggestedResponse = `Thank you for reaching out! We've received your message and will get back to you within 24 hours.`;
  }

  return {
    ticketId: ticket.id,
    subject: ticket.subject,
    category,
    sentiment,
    confidence: escalate ? 0.65 : 0.88,
    autoResponse: escalate ? null : autoResponse,
    suggestedResponse,
    escalateToHuman: escalate,
    reason: escalate ? `Sentiment: ${sentiment} — requires human empathy` : `Category: ${category} — auto-resolvable`,
  };
}
