import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getDeliveryStats, enqueueWebhookDelivery } from '@/lib/webhook-engine';

/**
 * GET /api/v1/webhooks/deliveries
 *   ?endpointId=...   filter by endpoint
 *   ?status=...       filter by status (PENDING, IN_FLIGHT, DELIVERED, RETRYING, FAILED, DEAD)
 *   ?limit=...        max 100, default 50
 *
 * Returns recent deliveries + aggregate stats for the health panel.
 *
 * POST /api/v1/webhooks/deliveries
 *   Manually enqueue a delivery (used by the webhook simulator UI or
 *   by tests). Body: { endpointId, event, payload }. Requires
 *   webhooks:write scope.
 */

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'webhooks:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const endpointId = url.searchParams.get('endpointId');
  const status = url.searchParams.get('status');
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);

  const where = {
    organizationId: auth.user!.organizationId,
    ...(endpointId ? { endpointId } : {}),
    ...(status ? { status } : {}),
  };

  const [rows, stats] = await Promise.all([
    db.webhookDelivery.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        endpointId: true,
        event: true,
        status: true,
        attempts: true,
        maxAttempts: true,
        nextAttemptAt: true,
        lastResponseCode: true,
        lastError: true,
        createdAt: true,
        updatedAt: true,
        deliveredAt: true,
      },
    }),
    getDeliveryStats(endpointId ?? undefined),
  ]);

  return apiSuccess({ deliveries: rows, stats }, { requestId });
}

const EnqueueSchema = z.object({
  endpointId: z.string().min(1),
  event: z.string().min(1).max(200),
  payload: z.record(z.string(), z.unknown()),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'webhooks:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = EnqueueSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
      requestId,
    );
  }

  // Verify the endpoint belongs to the caller's org.
  const endpoint = await db.webhookEndpoint.findFirst({
    where: {
      id: parsed.data.endpointId,
      organizationId: auth.user!.organizationId,
    },
    select: { id: true, url: true, active: true },
  });
  if (!endpoint) {
    return apiError('NOT_FOUND', 'Endpoint not found', { requestId });
  }

  const deliveryId = await enqueueWebhookDelivery({
    endpointId: parsed.data.endpointId,
    organizationId: auth.user!.organizationId,
    event: parsed.data.event,
    payload: parsed.data.payload,
  });

  return apiSuccess(
    {
      deliveryId,
      enqueued: !!deliveryId,
      message: deliveryId
        ? 'Delivery enqueued — the worker will process it within 30 seconds.'
        : 'Endpoint inactive or not subscribed to this event — no delivery scheduled.',
    },
    { requestId },
    201,
  );
}
