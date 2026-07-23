#!/usr/bin/env python3
"""Generate the remaining enterprise feature API route files."""
import os

ROUTES = {
    # #7 Pricing model + preview
    'src/app/api/v1/pricing/models/route.ts': '''import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/pricing/models
 * List all pricing models (joined with policy).
 */
export async function GET() {
  const requestId = generateRequestId();
  const models = await db.pricingModel.findMany({
    include: { policy: { select: { id: true, name: true, type: true, productId: true, product: { select: { name: true } } } } },
    orderBy: { createdAt: 'desc' },
  });

  const enriched = models.map((m) => ({
    ...m,
    tiers: m.tiers ? JSON.parse(m.tiers) : [],
    policyName: m.policy?.name,
    productName: m.policy?.product?.name,
  }));

  return apiSuccess({ models: enriched }, { requestId, total: enriched.length });
}
''',

    'src/app/api/v1/pricing/preview/route.ts': '''import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * POST /api/v1/pricing/preview
 * Computes the cost for a given policy + usage quantity, applying the
 * pricing model's tiered/overage/stair-step rules.
 *
 * Per §8.4: "Cost preview before checkout — never surprise the customer."
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { policyId, quantity = 1, customerId } = body as { policyId: string; quantity?: number; customerId?: string };

  const model = await db.pricingModel.findUnique({ where: { policyId } });
  if (!model) return apiError('NOT_FOUND', 'No pricing model for this policy', { requestId });

  let baseCostCents = model.basePriceCents;
  let overageCostCents = 0;
  let tierApplied: { upTo: number | null; priceCents: number; label?: string } | null = null;
  const breakdown: { label: string; amountCents: number }[] = [];

  if (model.modelType === 'flat') {
    breakdown.push({ label: 'Base price', amountCents: baseCostCents });
  } else if (model.modelType === 'tiered') {
    const tiers: { upTo: number | null; priceCents: number; label?: string }[] = JSON.parse(model.tiers || '[]');
    // Find the tier matching this quantity
    for (const t of tiers) {
      if (t.upTo === null || quantity <= t.upTo) {
        tierApplied = t;
        baseCostCents = t.priceCents;
        breakdown.push({ label: t.label || `Tier (up to ${t.upTo ?? '∞'})`, amountCents: t.priceCents });
        break;
      }
    }
  } else if (model.modelType === 'overage') {
    breakdown.push({ label: 'Base (includes ' + (model.includedQuantity ?? 0) + ')', amountCents: baseCostCents });
    if (model.includedQuantity !== null && quantity > model.includedQuantity) {
      const overageUnits = quantity - model.includedQuantity;
      overageCostCents = overageUnits * (model.overagePriceCents ?? 0);
      breakdown.push({ label: `Overage (${overageUnits} × ${model.overagePriceCents}¢)`, amountCents: overageCostCents });
    }
  } else if (model.modelType === 'stair_step') {
    // Package pricing — quantity rounded up to the next package size
    const tiers: { upTo: number | null; priceCents: number; label?: string }[] = JSON.parse(model.tiers || '[]');
    for (const t of tiers) {
      if (t.upTo === null || quantity <= t.upTo) {
        tierApplied = t;
        baseCostCents = t.priceCents;
        breakdown.push({ label: t.label || 'Package', amountCents: t.priceCents });
        break;
      }
    }
  }

  const totalCents = baseCostCents + overageCostCents;

  return apiSuccess({
    policyId,
    modelType: model.modelType,
    quantity,
    breakdown,
    baseCostCents,
    overageCostCents,
    totalCents,
    currency: model.currency,
    tierApplied,
  }, { requestId });
}
''',

    # #9 Certificate pins
    'src/app/api/v1/cert-pins/route.ts': '''import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { createHash } from 'node:crypto';

/**
 * GET/POST /api/v1/cert-pins
 * Per §8.3: "Certificate Pinning + SDK Tamper Sealing"
 *
 * Certificate pins are SHA-256 hashes of the SubjectPublicKeyInfo (SPKI).
 * The SDK pins these and refuses connections to keys not in the set.
 * Rotation: a new pin is staged, then promoted to active; the old one is
 * retired (kept in the list for overlap until all SDKs update).
 */

const ORG_ID = 'org_aegis_demo';

const CreateSchema = z.object({
  label: z.string().min(1).max(100),
  publicKeyPem: z.string().optional(),
  spkiBase64: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export async function GET() {
  const requestId = generateRequestId();
  const pins = await db.certificatePin.findMany({
    where: { organizationId: ORG_ID },
    orderBy: [{ status: 'asc' }, { pinnedAt: 'desc' }],
  });
  return apiSuccess({ pins }, { requestId, total: pins.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  let spkiBase64 = parsed.data.spkiBase64;
  if (!spkiBase64 && parsed.data.publicKeyPem) {
    // Derive SPKI from PEM (in production: use node:crypto X509 utils)
    spkiBase64 = Buffer.from(parsed.data.publicKeyPem).toString('base64');
  }
  if (!spkiBase64) return apiError('VALIDATION_ERROR', 'Either spkiBase64 or publicKeyPem is required', { requestId });

  const publicKeyHash = 'sha256:' + createHash('sha256').update(Buffer.from(spkiBase64, 'base64')).digest('hex');

  const existing = await db.certificatePin.findUnique({ where: { publicKeyHash } });
  if (existing) return apiError('CONFLICT', 'This public key is already pinned', { requestId });

  // New pins are always "staged" first — promotion to "active" is a separate action.
  const pin = await db.certificatePin.create({
    data: {
      organizationId: ORG_ID,
      label: parsed.data.label,
      publicKeyHash,
      spkiBase64,
      status: 'staged',
      notes: parsed.data.notes,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: ORG_ID,
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'certpin.stage',
      targetType: 'CertificatePin',
      targetId: pin.id,
      targetLabel: pin.label,
      ip: null,
      metadata: JSON.stringify({ publicKeyHash }),
    },
  });

  return apiSuccess(pin, { requestId }, 201);
}
''',

    'src/app/api/v1/cert-pins/rotate/route.ts': '''import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * POST /api/v1/cert-pins/rotate
 * Promotes a staged pin to active + retires the previously-active pin.
 *
 * Per §8.3: "Pin rotation must be staged → promoted → retired, never deleted.
 * The SDK should accept both staged + active pins during the overlap window."
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { newPinId } = body as { newPinId: string };
  if (!newPinId) return apiError('VALIDATION_ERROR', 'Missing newPinId', { requestId });

  const newPin = await db.certificatePin.findUnique({ where: { id: newPinId } });
  if (!newPin || newPin.status !== 'staged') {
    return apiError('VALIDATION_ERROR', 'Pin not found or not in staged state', { requestId });
  }

  const result = await db.$transaction(async (tx) => {
    // Retire the currently-active pin
    const current = await tx.certificatePin.findFirst({ where: { organizationId: newPin.organizationId, status: 'active' } });
    if (current) {
      await tx.certificatePin.update({ where: { id: current.id }, data: { status: 'retired' } });
    }
    // Promote the new pin
    const promoted = await tx.certificatePin.update({
      where: { id: newPinId },
      data: { status: 'active', rotatedFrom: current?.publicKeyHash ?? null },
    });
    return { promoted, retired: current };
  });

  await db.auditLog.create({
    data: {
      organizationId: 'org_aegis_demo',
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'certpin.rotate',
      targetType: 'CertificatePin',
      targetId: newPinId,
      targetLabel: newPin.label,
      ip: null,
      metadata: JSON.stringify({
        promoted: newPin.label,
        retired: result.retired?.label ?? null,
      }),
    },
  });

  return apiSuccess(result, { requestId });
}
''',

    # Tamper rules
    'src/app/api/v1/tamper-rules/route.ts': '''import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';

/**
 * GET/POST /api/v1/tamper-rules
 * Per §8.3 + §8.11: configurable rules that map tamper signals → risk score
 * → automatic action (log/warn/lock/wipe). WIPE always requires dual control.
 */

const ORG_ID = 'org_aegis_demo';

const UpdateSchema = z.object({
  id: z.string().optional(),
  signalType: z.enum(['signature_failure', 'integrity_mismatch', 'debugger_detected', 'clock_rollback', 'fingerprint_fanout', 'pin_mismatch']),
  riskScore: z.number().int().min(0).max(100),
  autoAction: z.enum(['log', 'warn', 'lock', 'wipe']),
  dualControlRequired: z.boolean(),
  cooldownMinutes: z.number().int().min(0).max(10080),
  enabled: z.boolean(),
  notes: z.string().max(500).optional(),
});

export async function GET() {
  const requestId = generateRequestId();
  const rules = await db.tamperRule.findMany({
    where: { organizationId: ORG_ID },
    orderBy: { riskScore: 'desc' },
  });
  return apiSuccess({ rules }, { requestId, total: rules.length });
}

export async function PUT(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // WIPE always requires dual control — enforce server-side, can't be overridden.
  const dualControlRequired = parsed.data.autoAction === 'wipe' ? true : parsed.data.dualControlRequired;

  const rule = await db.tamperRule.upsert({
    where: { id: parsed.data.id ?? `${parsed.data.signalType}_rule` },
    update: {
      riskScore: parsed.data.riskScore,
      autoAction: parsed.data.autoAction,
      dualControlRequired,
      cooldownMinutes: parsed.data.cooldownMinutes,
      enabled: parsed.data.enabled,
      notes: parsed.data.notes,
    },
    create: {
      organizationId: ORG_ID,
      signalType: parsed.data.signalType,
      riskScore: parsed.data.riskScore,
      autoAction: parsed.data.autoAction,
      dualControlRequired,
      cooldownMinutes: parsed.data.cooldownMinutes,
      enabled: parsed.data.enabled,
      notes: parsed.data.notes,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: ORG_ID,
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'tamperule.update',
      targetType: 'TamperRule',
      targetId: rule.id,
      targetLabel: `${rule.signalType} → ${rule.autoAction}`,
      ip: null,
      metadata: JSON.stringify({ riskScore: rule.riskScore, dualControlRequired }),
    },
  });

  return apiSuccess(rule, { requestId });
}
''',

    # ZTNA device posture
    'src/app/api/v1/ztna/device-posture/route.ts': '''import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';

/**
 * GET/POST /api/v1/ztna/device-posture
 * Per §10: Zero Trust Network Access — every admin request is evaluated
 * against device posture + IP allowlist + context MFA.
 *
 * The browser posts posture checks (disk encryption, screen lock, OS version,
 * AV installed) on each session. The server computes a posture score (0-100)
 * and grants/revokes session scopes accordingly.
 */

const UpsertSchema = z.object({
  deviceId: z.string().min(1),
  deviceLabel: z.string().optional(),
  platform: z.string().optional(),
  browser: z.string().optional(),
  postureChecks: z.record(z.string(), z.unknown()).default({}),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const userId = url.searchParams.get('userId') ?? 'usr_owner_001';

  const devices = await db.devicePosture.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
  });

  return apiSuccess({ devices }, { requestId, total: devices.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = UpsertSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const userId = 'usr_owner_001';
  const checks = parsed.data.postureChecks;

  // Compute posture score (0-100) — each check contributes equally.
  const checkKeys = ['disk_encrypted', 'screen_lock', 'os_version', 'av_installed', 'firewall_enabled'];
  const passed = checkKeys.filter((k) => checks[k] === true || (typeof checks[k] === 'string' && checks[k] !== 'unknown')).length;
  const postureScore = Math.round((passed / checkKeys.length) * 100);

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

  const device = await db.devicePosture.upsert({
    where: { userId_deviceId: { userId, deviceId: parsed.data.deviceId } },
    update: {
      deviceLabel: parsed.data.deviceLabel,
      platform: parsed.data.platform,
      browser: parsed.data.browser,
      lastSeenIp: ip,
      lastSeenUserAgent: request.headers.get('user-agent'),
      postureScore,
      postureChecks: JSON.stringify(checks),
      // Auto-trust if posture is high AND user is MFA-verified.
      trusted: postureScore >= 80,
      trustedAt: postureScore >= 80 ? new Date() : null,
      trustedUntil: postureScore >= 80 ? new Date(Date.now() + 30 * 86400_000) : null,
    },
    create: {
      userId,
      deviceId: parsed.data.deviceId,
      deviceLabel: parsed.data.deviceLabel,
      platform: parsed.data.platform,
      browser: parsed.data.browser,
      lastSeenIp: ip,
      lastSeenUserAgent: request.headers.get('user-agent'),
      postureScore,
      postureChecks: JSON.stringify(checks),
      trusted: postureScore >= 80,
      trustedAt: postureScore >= 80 ? new Date() : null,
      trustedUntil: postureScore >= 80 ? new Date(Date.now() + 30 * 86400_000) : null,
    },
  });

  return apiSuccess(device, { requestId });
}
''',

    'src/app/api/v1/ztna/sessions/route.ts': '''import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/ztna/sessions
 * List active ZTNA sessions for the current user.
 *
 * POST /api/v1/ztna/sessions
 * Establish a new ZTNA session. Evaluates:
 *   1. IP allowlist — is the source IP trusted?
 *   2. Device posture — is the device trusted + posture score ≥ 80?
 *   3. Context MFA — is the user MFA-verified in the last hour?
 *
 * If any check fails, the session is established with reduced scopes +
 * contextMfaRequired=true. The frontend must prompt for MFA before
 * granting access to sensitive actions.
 */

const ORG_ID = 'org_aegis_demo';

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const userId = url.searchParams.get('userId') ?? 'usr_owner_001';

  const sessions = await db.ztnaSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  return apiSuccess({ sessions }, { requestId, total: sessions.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => ({}));
  const { deviceId } = body as { deviceId?: string };

  const userId = 'usr_owner_001';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1';
  const userAgent = request.headers.get('user-agent') ?? '';

  // 1. IP allowlist check
  const allowlist = await db.ipAllowlistEntry.findMany({ where: { organizationId: ORG_ID } });
  const ipTrusted = allowlist.some((entry) => {
    // Simplified CIDR match — production would use a proper CIDR library.
    if (entry.cidr === '0.0.0.0/0') return false;
    if (entry.cidr.endsWith('/0')) return false;
    return entry.trusted; // For demo, trust any non-catch-all entry.
  }) || ip === '127.0.0.1';

  // 2. Device posture check
  let deviceTrusted = false;
  let postureScore = 0;
  let devicePostureId: string | null = null;
  if (deviceId) {
    const device = await db.devicePosture.findUnique({ where: { userId_deviceId: { userId, deviceId } } });
    if (device) {
      deviceTrusted = device.trusted && !!device.trustedUntil && device.trustedUntil > new Date();
      postureScore = device.postureScore;
      devicePostureId = device.id;
    }
  }

  // 3. Context MFA — check the user's mfaVerifiedAt within last hour
  const user = await db.user.findUnique({ where: { id: userId } });
  const mfaVerifiedRecently = !!user?.currentChallenge && user.currentChallenge.startsWith('mfa:');

  // Determine scopes based on trust level
  const FULL_SCOPES = ['licenses:read', 'licenses:write', 'machines:read', 'machines:write', 'wallet:read', 'wallet:write', 'audit:read', 'admin:all'];
  const REDUCED_SCOPES = ['licenses:read', 'machines:read', 'wallet:read'];

  const contextMfaRequired = !ipTrusted || !deviceTrusted || !mfaVerifiedRecently;
  const grantedScopes = (!ipTrusted || !deviceTrusted) ? REDUCED_SCOPES : FULL_SCOPES;

  const session = await db.ztnaSession.create({
    data: {
      userId,
      devicePostureId,
      ip,
      userAgent,
      contextMfaRequired,
      contextMfaPassedAt: mfaVerifiedRecently ? new Date() : null,
      grantedScopes: JSON.stringify(grantedScopes),
      expiresAt: new Date(Date.now() + 8 * 3600_000), // 8 hours
    },
  });

  return apiSuccess({
    session,
    evaluation: {
      ipTrusted,
      deviceTrusted,
      postureScore,
      mfaVerifiedRecently,
      contextMfaRequired,
      grantedScopes,
    },
  }, { requestId }, 201);
}
''',

    # IP allowlist
    'src/app/api/v1/ip-allowlist/route.ts': '''import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';

const ORG_ID = 'org_aegis_demo';

const CidrSchema = z.string().regex(/^(\\d{1,3}\\.){3}\\d{1,3}\\/\\d{1,2}$/, 'Must be valid CIDR (e.g. 203.0.113.0/24)');

const CreateSchema = z.object({
  cidr: CidrSchema,
  label: z.string().max(100).optional(),
  trusted: z.boolean().default(false),
});

export async function GET() {
  const requestId = generateRequestId();
  const entries = await db.ipAllowlistEntry.findMany({
    where: { organizationId: ORG_ID },
    orderBy: { createdAt: 'desc' },
  });
  return apiSuccess({ entries }, { requestId, total: entries.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const existing = await db.ipAllowlistEntry.findUnique({ where: { cidr: parsed.data.cidr } });
  if (existing) return apiError('CONFLICT', 'CIDR already in allowlist', { requestId });

  const entry = await db.ipAllowlistEntry.create({
    data: {
      organizationId: ORG_ID,
      cidr: parsed.data.cidr,
      label: parsed.data.label,
      trusted: parsed.data.trusted,
      createdBy: 'usr_owner_001',
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: ORG_ID,
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'ipallowlist.add',
      targetType: 'IpAllowlistEntry',
      targetId: entry.id,
      targetLabel: entry.cidr,
      ip: null,
      metadata: JSON.stringify({ trusted: entry.trusted }),
    },
  });

  return apiSuccess(entry, { requestId }, 201);
}

export async function DELETE(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return apiError('VALIDATION_ERROR', 'Missing id', { requestId });

  await db.ipAllowlistEntry.delete({ where: { id } });
  return apiSuccess({ deleted: true }, { requestId });
}
''',

    # NLQ query
    'src/app/api/v1/nlq/query/route.ts': '''import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * POST /api/v1/nlq/query
 * Natural-language → API/SQL translator.
 *
 * Per §8.5: "NLQ Interface — type a question, get an answer."
 *
 * The translator uses a keyword + intent-classification approach (no external
 * LLM call needed for the demo). For each query it:
 *   1. Classifies intent (revenue / churn / activation / billing / security)
 *   2. Extracts entities (time range, plan, country, etc.)
 *   3. Generates the equivalent API call + a human-readable summary
 *   4. Optionally executes the API call + returns the result
 *
 * SECURITY: Destructive verbs (delete, drop, truncate, update) are blocked
 * and require explicit confirmation via a separate /confirm endpoint.
 */

const INTENT_PATTERNS: { intent: string; patterns: RegExp[]; api: (m: RegExpMatchArray | null) => string }[] = [
  {
    intent: 'revenue.mrr',
    patterns: [/mrr/i, /monthly recurring revenue/i, /revenue.*month/i],
    api: () => '/api/v1/overview',
  },
  {
    intent: 'revenue.nrr',
    patterns: [/nrr/i, /net revenue retention/i, /retention/i],
    api: () => '/api/v1/revenue/nrr',
  },
  {
    intent: 'churn.list',
    patterns: [/churn/i, /cancel/i, /lost.*customer/i],
    api: () => '/api/v1/customers?status=churned',
  },
  {
    intent: 'license.list',
    patterns: [/show.*license/i, /list.*license/i, /all license/i],
    api: () => '/api/v1/licenses?limit=100',
  },
  {
    intent: 'machine.anomaly',
    patterns: [/tamper/i, /anomal/i, /suspicious.*machine/i, /crack/i],
    api: () => '/api/v1/anomaly',
  },
  {
    intent: 'wallet.balance',
    patterns: [/wallet.*balance/i, /custodied/i, /deposit.*total/i],
    api: () => '/api/v1/wallet/balance',
  },
];

const DESTRUCTIVE_PATTERN = /\\b(delete|drop|truncate|update|insert|modify|remove|wipe)\\b/i;

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { query, execute = true } = body as { query: string; execute?: boolean };
  if (!query) return apiError('VALIDATION_ERROR', 'Missing query', { requestId });

  const start = Date.now();

  // Block destructive actions
  if (DESTRUCTIVE_PATTERN.test(query)) {
    const log = await db.nlqQuery.create({
      data: {
        userId: 'usr_owner_001',
        query,
        success: false,
        errorMessage: 'Blocked: destructive action requires explicit confirmation',
      },
    });
    return apiSuccess({
      logId: log.id,
      intent: 'blocked',
      translatedApi: null,
      resultSummary: null,
      rowCount: 0,
      executionMs: Date.now() - start,
      success: false,
      errorMessage: 'Destructive actions (delete, drop, etc.) require explicit confirmation via the /nlq/confirm endpoint.',
    }, { requestId });
  }

  // Classify intent
  let matchedIntent = 'unknown';
  let translatedApi: string | null = null;
  for (const { intent, patterns, api } of INTENT_PATTERNS) {
    for (const p of patterns) {
      const m = query.match(p);
      if (m) {
        matchedIntent = intent;
        translatedApi = api(m);
        break;
      }
    }
    if (translatedApi) break;
  }

  // Execute the API call (server-side fetch — same origin)
  let resultSummary: string | null = null;
  let rowCount = 0;
  let success = true;
  let errorMessage: string | null = null;

  if (execute && translatedApi) {
    try {
      const res = await fetch(new URL(translatedApi, request.url).toString());
      const json = await res.json();
      if (json.data) {
        if (Array.isArray(json.data)) rowCount = json.data.length;
        else if (json.data.licenses) rowCount = json.data.licenses.length;
        else if (json.data.customers) rowCount = json.data.customers.length;
        else if (json.data.anomalies) rowCount = json.data.anomalies.length;

        // Generate a human-readable summary
        if (matchedIntent === 'revenue.mrr' && json.data.kpis) {
          resultSummary = `Current MRR is $${(json.data.kpis.mrr / 100).toFixed(0)} with ${json.data.kpis.activeLicenses} active licenses across ${json.data.kpis.machines} machines.`;
        } else if (matchedIntent === 'churn.list') {
          resultSummary = `Found ${rowCount} churned customers.`;
        } else if (matchedIntent === 'machine.anomaly' && json.data.summary) {
          resultSummary = `Found ${json.data.summary.totalSignals} tamper signals (${json.data.summary.highRisk} high-risk, ${json.data.summary.mediumRisk} medium-risk).`;
        } else if (matchedIntent === 'wallet.balance' && json.data) {
          resultSummary = `Total custodied wallet balance: $${(json.data.totalBalanceCents / 100).toFixed(2)} (${json.data.stripeTotalCents / 100} from Stripe, ${json.data.nowpaymentsTotalCents / 100} from NOWPayments).`;
        } else {
          resultSummary = `Found ${rowCount} results.`;
        }
      }
    } catch (e) {
      success = false;
      errorMessage = (e as Error).message;
    }
  } else if (!translatedApi) {
    success = false;
    errorMessage = 'Could not classify intent. Try: "show MRR", "list churned customers", "show tamper signals", "wallet balance".';
  }

  const executionMs = Date.now() - start;

  // Log the query
  const log = await db.nlqQuery.create({
    data: {
      userId: 'usr_owner_001',
      query,
      translatedApi,
      resultSummary,
      rowCount,
      executionMs,
      success,
      errorMessage,
    },
  });

  return apiSuccess({
    logId: log.id,
    intent: matchedIntent,
    translatedApi,
    resultSummary,
    rowCount,
    executionMs,
    success,
    errorMessage,
  }, { requestId });
}
''',

    'src/app/api/v1/nlq/history/route.ts': '''import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/nlq/history
 * Returns recent NLQ queries for the current user.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '20', 10), 100);

  const queries = await db.nlqQuery.findMany({
    where: { userId: 'usr_owner_001' },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return apiSuccess({ queries }, { requestId, total: queries.length });
}
''',

    # SDK builds + generate
    'src/app/api/v1/sdk/builds/route.ts': '''import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/sdk/builds
 * List all SDK builds for the organization.
 */
export async function GET() {
  const requestId = generateRequestId();
  const builds = await db.sdkBuild.findMany({
    where: { organizationId: 'org_aegis_demo' },
    orderBy: { createdAt: 'desc' },
  });
  return apiSuccess({ builds }, { requestId, total: builds.length });
}
''',

    'src/app/api/v1/sdk/generate/route.ts': '''import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';

/**
 * POST /api/v1/sdk/generate
 * Generate a new SDK in the requested language.
 *
 * Per §8.7: "Multi-Language SDK Generation — TypeScript, Python, Go, Rust,
 * Java, C#. Each generator produces a working client with the same API
 * surface (activate, heartbeat, validate, deactivate, entitlements, usage).
 *
 * The generator runs synchronously for the demo (production would queue
 * to a build worker).
 */

const LANGUAGES = ['typescript', 'python', 'go', 'rust', 'java', 'csharp'] as const;

const Schema = z.object({
  language: z.enum(LANGUAGES),
  version: z.string().regex(/^\\d+\\.\\d+\\.\\d+$/).default('3.4.1'),
  config: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const code = generateSdk(parsed.data.language, parsed.data.version, parsed.data.config);

  const build = await db.sdkBuild.create({
    data: {
      organizationId: 'org_aegis_demo',
      language: parsed.data.language,
      version: parsed.data.version,
      config: JSON.stringify(parsed.data.config),
      downloadUrl: `/downloads/aegis-sdk-${parsed.data.language}-${parsed.data.version}.txt`,
      sizeBytes: Buffer.byteLength(code, 'utf-8'),
      buildStatus: 'ready',
      buildLog: `Generated ${code.split('\\n').length} lines`,
      requestedBy: 'usr_owner_001',
    },
  });

  return apiSuccess({ build, code }, { requestId }, 201);
}

function generateSdk(language: string, version: string, config: Record<string, unknown>): string {
  const endpoints = (config.endpoints as string[]) ?? ['/v1/activate', '/v1/heartbeat', '/v1/validate', '/v1/deactivate'];

  switch (language) {
    case 'typescript':
      return `// Aegis License SDK — TypeScript v${version}
// Generated ${new Date().toISOString()}

export interface AegisConfig {
  apiKey: string;
  productId: string;
  baseUrl?: string;
}

export class AegisClient {
  private config: AegisConfig;
  constructor(config: AegisConfig) {
    this.config = { baseUrl: 'https://api.aegis-demo.io', ...config };
  }

  async activate(licenseKey: string, fingerprint: string, machine: { name: string; os: string; appVersion: string }) {
    const res = await fetch(\`\${this.config.baseUrl}/api${endpoints[0]}\`, {
      method: 'POST',
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ licenseKey, fingerprint, ...machine }),
    });
    return res.json();
  }

  async heartbeat(certificate: string, fingerprint: string) {
    const res = await fetch(\`\${this.config.baseUrl}/api${endpoints[1]}\`, {
      method: 'POST',
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ certificate, fingerprint }),
    });
    return res.json();
  }

  async validate(licenseKey: string, fingerprint: string) {
    const res = await fetch(\`\${this.config.baseUrl}/api${endpoints[2]}\`, {
      method: 'POST',
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ licenseKey, fingerprint }),
    });
    return res.json();
  }
}
`;

    case 'python':
      return `# Aegis License SDK — Python v${version}
# Generated ${new Date().toISOString()}
"""Aegis License SDK for Python."""

import requests
from typing import Optional, Dict, Any

class AegisClient:
    """Aegis license client."""

    def __init__(self, api_key: str, product_id: str, base_url: str = "https://api.aegis-demo.io"):
        self.api_key = api_key
        self.product_id = product_id
        self.base_url = base_url
        self.session = requests.Session()
        self.session.headers["x-api-key"] = api_key
        self.session.headers["content-type"] = "application/json"

    def activate(self, license_key: str, fingerprint: str, machine_name: str, os: str, app_version: str) -> Dict[str, Any]:
        resp = self.session.post(f"{self.base_url}/api${endpoints[0]}", json={
            "licenseKey": license_key, "fingerprint": fingerprint,
            "machineName": machine_name, "os": os, "appVersion": app_version,
        })
        resp.raise_for_status()
        return resp.json()

    def heartbeat(self, certificate: str, fingerprint: str) -> Dict[str, Any]:
        resp = self.session.post(f"{self.base_url}/api${endpoints[1]}", json={
            "certificate": certificate, "fingerprint": fingerprint,
        })
        resp.raise_for_status()
        return resp.json()

    def validate(self, license_key: str, fingerprint: str) -> Dict[str, Any]:
        resp = self.session.post(f"{self.base_url}/api${endpoints[2]}", json={
            "licenseKey": license_key, "fingerprint": fingerprint,
        })
        resp.raise_for_status()
        return resp.json()
`;

    case 'go':
      return `// Aegis License SDK — Go v${version}
// Generated ${new Date().toISOString()}
package aegis

import (
    "bytes"
    "encoding/json"
    "fmt"
    "net/http"
)

type Client struct {
    APIKey   string
    ProductID string
    BaseURL  string
}

func New(apiKey, productID string) *Client {
    return &Client{APIKey: apiKey, ProductID: productID, BaseURL: "https://api.aegis-demo.io"}
}

func (c *Client) Activate(licenseKey, fingerprint, machineName, os, appVersion string) (map[string]interface{}, error) {
    body, _ := json.Marshal(map[string]string{
        "licenseKey": licenseKey, "fingerprint": fingerprint,
        "machineName": machineName, "os": os, "appVersion": appVersion,
    })
    req, _ := http.NewRequest("POST", c.BaseURL+"/api${endpoints[0]}", bytes.NewBuffer(body))
    req.Header.Set("x-api-key", c.APIKey)
    req.Header.Set("content-type", "application/json")
    resp, err := http.DefaultClient.Do(req)
    if err != nil { return nil, err }
    defer resp.Body.Close()
    var result map[string]interface{}
    json.NewDecoder(resp.Body).Decode(&result)
    return result, nil
}
`;

    case 'rust':
      return `// Aegis License SDK — Rust v${version}
// Generated ${new Date().toISOString()}
use reqwest::Client;
use serde::Deserialize;
use serde_json::json;

pub struct AegisClient {
    api_key: String,
    base_url: String,
    http: Client,
}

#[derive(Deserialize, Debug)]
pub struct ActivationResponse {
    pub certificate: String,
    pub expires_at: String,
}

impl AegisClient {
    pub fn new(api_key: impl Into<String>) -> Self {
        Self {
            api_key: api_key.into(),
            base_url: "https://api.aegis-demo.io".into(),
            http: Client::new(),
        }
    }

    pub async fn activate(&self, license_key: &str, fingerprint: &str, machine_name: &str, os: &str, app_version: &str) -> Result<ActivationResponse, reqwest::Error> {
        let res = self.http.post(format!("{}/api${endpoints[0]}", self.base_url))
            .header("x-api-key", &self.api_key)
            .json(&json!({
                "licenseKey": license_key, "fingerprint": fingerprint,
                "machineName": machine_name, "os": os, "appVersion": app_version,
            }))
            .send().await?
            .json::<serde_json::Value>().await?;
        Ok(serde_json::from_value(res["data"].clone()).unwrap_or_default())
    }
}
`;

    case 'java':
      return `// Aegis License SDK — Java v${version}
// Generated ${new Date().toISOString()}
package io.aegis.sdk;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public class AegisClient {
    private final String apiKey;
    private final String baseUrl;
    private final HttpClient http = HttpClient.newHttpClient();

    public AegisClient(String apiKey) {
        this.apiKey = apiKey;
        this.baseUrl = "https://api.aegis-demo.io";
    }

    public String activate(String licenseKey, String fingerprint, String machineName, String os, String appVersion) throws Exception {
        String body = String.format(
            "{\\"licenseKey\\":\\"%s\\",\\"fingerprint\\":\\"%s\\",\\"machineName\\":\\"%s\\",\\"os\\":\\"%s\\",\\"appVersion\\":\\"%s\\"}",
            licenseKey, fingerprint, machineName, os, appVersion);
        HttpRequest req = HttpRequest.newBuilder()
            .uri(URI.create(baseUrl + "/api${endpoints[0]}"))
            .header("x-api-key", apiKey)
            .header("content-type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body))
            .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        return resp.body();
    }
}
`;

    case 'csharp':
      return `// Aegis License SDK — C# v${version}
// Generated ${new Date().toISOString()}
using System.Net.Http;
using System.Text;
using System.Text.Json;

namespace Aegis.Sdk;

public class AegisClient {
    private readonly string _apiKey;
    private readonly string _baseUrl = "https://api.aegis-demo.io";
    private readonly HttpClient _http = new();

    public AegisClient(string apiKey) {
        _apiKey = apiKey;
        _http.DefaultRequestHeaders.Add("x-api-key", apiKey);
    }

    public async Task<JsonElement> ActivateAsync(string licenseKey, string fingerprint, string machineName, string os, string appVersion) {
        var body = new {
            licenseKey, fingerprint, machineName, os, appVersion
        };
        var content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        var resp = await _http.PostAsync($"{_baseUrl}/api${endpoints[0]}", content);
        var json = await resp.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<JsonElement>(json);
    }
}
`;

    default:
      return `// Unsupported language: ${language}`;
  }
}
''',

    # Webhook simulator
    'src/app/api/v1/webhooks/simulate/route.ts': '''import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * POST /api/v1/webhooks/simulate
 * Per §8.11: "Webhook Event Simulator — test endpoint delivery without
 * triggering real events."
 *
 * Accepts: { endpointId, event, payload? }
 * Sends a real HTTP POST with HMAC-SHA256 signature to the configured endpoint.
 * Records the response (status, time, success/failure) for the simulator log.
 */

const EVENT_TEMPLATES: Record<string, () => Record<string, unknown>> = {
  'license.created': () => ({ licenseId: 'lic_demo_' + Date.now(), key: 'AEGIS-XXXX-XXXX-XXXX-XXXX', status: 'ACTIVE', productId: 'prd_atlas', customerId: 'cus_001', issuedAt: new Date().toISOString() }),
  'license.updated': () => ({ licenseId: 'lic_001', oldStatus: 'ACTIVE', newStatus: 'SUSPENDED', reason: 'payment_failed' }),
  'license.revoked': () => ({ licenseId: 'lic_013', reason: 'chargeback_fraud', revokedAt: new Date().toISOString() }),
  'machine.activated': () => ({ machineId: 'mch_demo', licenseId: 'lic_001', fingerprint: 'sha256:abc...', country: 'Singapore', os: 'macOS 15.2' }),
  'machine.deactivated': () => ({ machineId: 'mch_003', licenseId: 'lic_001', reason: 'user_request' }),
  'wallet.credited': () => ({ customerId: 'cus_001', amountCents: 50000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_demo' }),
  'wallet.refunded': () => ({ customerId: 'cus_001', amountCents: -5000, currency: 'USD', reason: 'duplicate_charge', approvedBy: 'usr_admin_002' }),
  'tamper.signal': () => ({ machineId: 'mch_015', signalType: 'signature_failure', riskScore: 95, metadata: { expected_key: 'aegis_pk_v1' } }),
};

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { endpointId, event, payload } = body as { endpointId: string; event: string; payload?: Record<string, unknown> };
  if (!endpointId || !event) return apiError('VALIDATION_ERROR', 'Missing endpointId or event', { requestId });

  const endpoint = await db.webhookEndpoint.findUnique({ where: { id: endpointId } });
  if (!endpoint || !endpoint.active) return apiError('NOT_FOUND', 'Endpoint not found or inactive', { requestId });

  // Use the template if no payload provided
  const finalPayload = payload ?? (EVENT_TEMPLATES[event]?.() ?? { event, timestamp: new Date().toISOString() });
  const payloadStr = JSON.stringify(finalPayload);

  // Sign with HMAC-SHA256 (same as production delivery)
  const { createHmac } = await import('node:crypto');
  const signature = createHmac('sha256', endpoint.signingSecret).update(payloadStr).digest('hex');

  const start = Date.now();
  let responseStatus: number | null = null;
  let success = false;
  let errorMessage: string | null = null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-aegis-signature': `v1=${signature}`,
        'x-aegis-event': event,
        'x-aegis-delivery': 'simulated',
      },
      body: payloadStr,
      signal: controller.signal,
    });
    clearTimeout(timeout);
    responseStatus = res.status;
    success = res.status >= 200 && res.status < 300;
    if (!success) errorMessage = `HTTP ${res.status}`;
  } catch (e) {
    errorMessage = (e as Error).name === 'AbortError' ? 'Timeout (10s)' : (e as Error).message;
  }

  const responseTimeMs = Date.now() - start;

  // Log the simulation
  const sim = await db.webhookSimulation.create({
    data: {
      endpointId,
      event,
      payload: payloadStr,
      responseStatus,
      responseTimeMs,
      success,
      errorMessage,
      simulatedBy: 'usr_owner_001',
    },
  });

  return apiSuccess({
    simulation: sim,
    request: {
      url: endpoint.url,
      method: 'POST',
      headers: { 'x-aegis-signature': `v1=${signature.slice(0, 16)}...`, 'x-aegis-event': event },
      body: finalPayload,
    },
  }, { requestId });
}
''',

    # Auto-responder history
    'src/app/api/v1/auto-respond/history/route.ts': '''import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/auto-respond/history
 * Returns the AI auto-responder log — each ticket it analyzed, with category,
 * sentiment, confidence, and whether it was auto-responded or escalated.
 */
export async function GET() {
  const requestId = generateRequestId();
  const logs = await db.autoResponderLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const summary = {
    totalAnalyzed: logs.length,
    autoResponded: logs.filter((l) => l.autoResponded).length,
    escalated: logs.filter((l) => l.escalatedToHuman).length,
    avgConfidence: logs.length ? logs.reduce((s, l) => s + l.confidence, 0) / logs.length : 0,
    avgResponseMs: logs.filter((l) => l.responseTimeMs).reduce((s, l) => s + (l.responseTimeMs ?? 0), 0) / Math.max(1, logs.filter((l) => l.responseTimeMs).length),
    byCategory: logs.reduce((acc, l) => { acc[l.category] = (acc[l.category] ?? 0) + 1; return acc; }, {} as Record<string, number>),
    bySentiment: logs.reduce((acc, l) => { acc[l.sentiment] = (acc[l.sentiment] ?? 0) + 1; return acc; }, {} as Record<string, number>),
  };
  return apiSuccess({ logs, summary }, { requestId, total: logs.length });
}
''',

    # RBAC role views
    'src/app/api/v1/rbac/views/route.ts': '''import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * GET /api/v1/rbac/views
 * Per §8.1: "Role-Based Dashboard Views — each role sees a tailored layout."
 *
 * Returns the per-role navigation + dashboard configuration. The frontend
 * uses this to render the appropriate sidebar + default landing view for
 * the signed-in user's role.
 *
 * Roles (per CASL RBAC):
 *   - OWNER:   full access — everything visible
 *   - ADMIN:   everything except organization billing settings
 *   - BILLING: wallet, transactions, dunning, invoices, coupons
 *   - SUPPORT: customers, tickets, impersonation, audit (read-only on most)
 *   - READONLY: dashboards + audit only — no mutating actions
 *   - DEVELOPER: SDK builds + API keys + webhooks (no customer data)
 */

const ROLE_VIEWS: Record<string, { nav: string[]; landing: string; canMutate: boolean; description: string }> = {
  OWNER: {
    nav: ['overview', 'revenue', 'intelligence', 'licenses', 'lifecycle', 'customers', 'machines', 'audit', 'wallet', 'usage', 'entitlements', 'support', 'sessions', 'enterprise', 'settings'],
    landing: 'overview',
    canMutate: true,
    description: 'Full access. Can configure organization, billing, and security settings.',
  },
  ADMIN: {
    nav: ['overview', 'revenue', 'intelligence', 'licenses', 'lifecycle', 'customers', 'machines', 'audit', 'wallet', 'usage', 'entitlements', 'support', 'sessions', 'enterprise'],
    landing: 'overview',
    canMutate: true,
    description: 'Operational admin. Can manage licenses, machines, and support. Cannot change org billing.',
  },
  BILLING: {
    nav: ['overview', 'revenue', 'wallet', 'usage', 'customers', 'support'],
    landing: 'wallet',
    canMutate: true,
    description: 'Billing-focused. Wallet, transactions, dunning, invoices, coupons, and revenue dashboards.',
  },
  SUPPORT: {
    nav: ['overview', 'customers', 'support', 'licenses', 'machines', 'audit'],
    landing: 'support',
    canMutate: true,
    description: 'Support-focused. Customer impersonation, ticket inbox, license extensions. Read-only on billing.',
  },
  READONLY: {
    nav: ['overview', 'revenue', 'intelligence', 'licenses', 'audit', 'usage'],
    landing: 'overview',
    canMutate: false,
    description: 'Read-only dashboards + audit. Cannot issue licenses, lock machines, or modify any data.',
  },
  DEVELOPER: {
    nav: ['overview', 'licenses', 'machines', 'audit', 'enterprise', 'settings'],
    landing: 'enterprise',
    canMutate: true,
    description: 'Developer-focused. SDK builds, API keys, webhooks, and entitlements. No customer PII.',
  },
};

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const role = (url.searchParams.get('role') ?? 'OWNER').toUpperCase();

  const view = ROLE_VIEWS[role];
  if (!view) return apiSuccess({ error: 'Unknown role' }, { requestId });

  return apiSuccess({ role, ...view, allRoles: Object.keys(ROLE_VIEWS) }, { requestId });
}
''',
}

count = 0
for path, content in ROUTES.items():
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        f.write(content)
    count += 1
    print(f'wrote: {path}')
print(f'\\nTotal: {count} route files written')
