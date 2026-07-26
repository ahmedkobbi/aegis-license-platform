import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

const Schema = z.object({
  name: z.string().min(1).max(100),
  trigger: z.enum(['license.expiring', 'license.expired', 'payment.failed', 'usage.threshold', 'tamper.detected', 'customer.churn_risk']),
  triggerConditions: z.record(z.string(), z.unknown()).default({}),
  action: z.enum(['notify', 'extend', 'suspend', 'escalate', 'webhook', 'email']),
  actionParams: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(true),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'licenses:read' });
  if (!auth.ok) return auth.response!;

  const rules = await db.lifecycleRule.findMany({
    where: { organizationId: auth.user!.organizationId },
    orderBy: { createdAt: 'desc' },
  });

  const enriched = rules.map((r) => ({
    ...r,
    triggerConditions: r.triggerConditions ? JSON.parse(r.triggerConditions) : {},
    actionParams: r.actionParams ? JSON.parse(r.actionParams) : {},
  }));

  return apiSuccess({ rules: enriched }, { requestId, total: enriched.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const rule = await db.lifecycleRule.create({
    data: {
      organizationId: auth.user!.organizationId,
      name: parsed.data.name,
      trigger: parsed.data.trigger,
      triggerConditions: JSON.stringify(parsed.data.triggerConditions),
      action: parsed.data.action,
      actionParams: JSON.stringify(parsed.data.actionParams),
      enabled: parsed.data.enabled,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: auth.user!.organizationId,
      actorId: auth.user!.id,
      actorName: auth.user!.email,
      action: 'lifecyclerule.create',
      targetType: 'LifecycleRule',
      targetId: rule.id,
      targetLabel: rule.name,
      ip: null,
      metadata: JSON.stringify({ trigger: rule.trigger, action: rule.action }),
    },
  }).catch(() => {});

  return apiSuccess({
    ...rule,
    triggerConditions: parsed.data.triggerConditions,
    actionParams: parsed.data.actionParams,
  }, { requestId }, 201);
}
