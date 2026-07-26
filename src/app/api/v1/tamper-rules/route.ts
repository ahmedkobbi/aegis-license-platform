import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET/POST /api/v1/tamper-rules
 * Per §8.3 + §8.11: configurable rules that map tamper signals → risk score
 * → automatic action (log/warn/lock/wipe). WIPE always requires dual control.
 */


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

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const rules = await db.tamperRule.findMany({
    where: { organizationId: 'org_aegis_demo' },
    orderBy: { riskScore: 'desc' },
  });
  return apiSuccess({ rules }, { requestId, total: rules.length });
}

export async function PUT(request: Request) {
  const auth = await requireAuth(request, { scope: 'tamperules:write' });
  if (!auth.ok) return auth.response!;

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
      organizationId: 'org_aegis_demo',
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
      organizationId: 'org_aegis_demo',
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
