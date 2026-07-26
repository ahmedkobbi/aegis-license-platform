import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { enqueueWebhookDelivery } from '@/lib/webhook-engine';
import { z } from 'zod';

/**
 * POST /api/v1/portal/machines/[machineId]/deactivate
 *
 * Customer self-service machine deactivation. The customer can deactivate
 * a machine that's linked to one of their licenses (e.g. they sold the
 * computer, or it was stolen).
 *
 * SECURITY:
 *   - Auth required with role: CUSTOMER
 *   - The machine must belong to a license owned by the session's customer
 *     (verified server-side via the License relation — no client trust)
 *   - Rate-limited to 10/hour per customer (prevents abuse)
 *   - Audit log records the deactivation with the customer as actor
 *   - Webhook event `machine.deactivated` is enqueued for delivery
 *
 * SIDE EFFECTS:
 *   - Machine.deactivatedAt is set to now
 *   - Machine.lastSeenAt is updated
 *   - Audit log entry created (action: portal.machine.deactivate)
 *   - Webhook delivery enqueued (event: machine.deactivated)
 *
 * The machine is NOT deleted — the record is retained for audit + license
 * activation count tracking. The license's `maxActivations` count is
 * recomputed from active machines only.
 */

const ReasonSchema = z.object({
  reason: z.string().max(500).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ machineId: string }> },
) {
  const auth = await requireAuth(request, { role: ['CUSTOMER'] });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const customerId = auth.user!.customerId;
  const { machineId } = await params;

  if (!customerId) {
    return apiError('FORBIDDEN', 'Customer account not linked', { requestId, status: 403 });
  }

  // Rate limit: 10 deactivations / hour per customer.
  const rl = await checkRateLimit(`rl:portal-deactivate:${customerId}`, {
    limit: 10,
    windowMs: 60 * 60_000,
  });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many deactivations — try again later', {
      requestId,
      status: 429,
    });
  }

  // Parse the optional reason.
  let reason: string | undefined;
  try {
    const body = await request.json();
    const parsed = ReasonSchema.safeParse(body);
    if (parsed.success) reason = parsed.data.reason;
  } catch { /* empty body is fine */ }

  // Load the machine + verify ownership through the License relation.
  // This is the CRITICAL security check: the machine must belong to a
  // license owned by this customer. We do this in a single query with a
  // relation join so there's no race condition.
  const machine = await db.machine.findFirst({
    where: {
      id: machineId,
      license: { customerId },
    },
    select: {
      id: true,
      name: true,
      fingerprint: true,
      licenseId: true,
      deactivatedAt: true,
      license: { select: { key: true, product: { select: { organizationId: true } } } },
    },
  });

  if (!machine) {
    // Don't reveal whether the machine exists — generic 404.
    return apiError('NOT_FOUND', 'Machine not found', { requestId });
  }

  if (machine.deactivatedAt) {
    return apiError('CONFLICT', 'Machine is already deactivated', { requestId, status: 409 });
  }

  const orgId = machine.license.product.organizationId;

  // Deactivate the machine in a transaction with the audit log.
  const now = new Date();
  await db.$transaction([
    db.machine.update({
      where: { id: machineId },
      data: {
        deactivatedAt: now,
        lastSeenAt: now,
      },
    }),
    db.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: auth.user!.id,
        actorName: auth.user!.email,
        action: 'portal.machine.deactivate',
        targetType: 'Machine',
        targetId: machineId,
        targetLabel: machine.name ?? machine.fingerprint.slice(0, 16),
        ip,
        metadata: JSON.stringify({
          selfService: true,
          customerId,
          licenseKey: machine.license.key,
          reason: reason ?? null,
        }),
      },
    }),
  ]);

  // Enqueue webhook delivery (fire-and-forget — don't block the response).
  const endpoints = await db.webhookEndpoint.findMany({
    where: { organizationId: orgId, active: true },
    select: { id: true, events: true },
  });
  for (const ep of endpoints) {
    try {
      const events = JSON.parse(ep.events);
      if (events.includes('*') || events.includes('machine.deactivated')) {
        void enqueueWebhookDelivery({
          endpointId: ep.id,
          organizationId: orgId,
          event: 'machine.deactivated',
          payload: {
            machineId,
            licenseKey: machine.license.key,
            customerName: auth.user!.name,
            reason: reason ?? null,
            deactivatedAt: now.toISOString(),
          },
        });
      }
    } catch { /* skip endpoints with invalid events JSON */ }
  }

  return apiSuccess(
    {
      machineId,
      deactivated: true,
      deactivatedAt: now.toISOString(),
    },
    { requestId },
  );
}
