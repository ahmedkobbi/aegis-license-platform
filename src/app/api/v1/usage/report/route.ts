import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getClientIp, getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-middleware';
import { flagByKey } from '@/lib/entitlements';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/usage/report
 *
 * The SDK calls this to report metered usage. Batched — the SDK queues
 * events locally and flushes every 30s or 100 events (whichever first).
 *
 * Idempotent: if Idempotency-Key is provided, duplicate reports are
 * deduplicated (the same event ID won't be counted twice).
 *
 * Per master spec §8.2: entitlements JSON blob includes "numeric limits" —
 * this endpoint is how those limits get enforced.
 */

const UsageEventSchema = z.object({
  id: z.string().min(1), // client-generated UUID for dedup
  customerId: z.string().min(1),
  licenseId: z.string().optional(),
  feature: z.string().min(1), // flag key
  quantity: z.number().int().positive(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.string().datetime().or(z.string().min(1)), // ISO or any parseable
});

const ReportSchema = z.object({
  events: z.array(UsageEventSchema).min(1).max(500), // max 500 events per batch
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rlConfig = getRateLimitConfig('POST', '/v1/usage/report');
  const rl = await checkRateLimit(`rl:usage:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey) {
    const cached = getIdempotentResponse(`usage:${idempotencyKey}`);
    if (cached) return apiSuccess(cached.body, { requestId });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = ReportSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );
  }

  // Pre-load all customers referenced in the batch (single round-trip).
  const customerIds = Array.from(new Set(parsed.data.events.map((e) => e.customerId)));
  const customers = await db.customer.findMany({
    where: { id: { in: customerIds } },
    select: { id: true },
  });
  const validCustomerIds = new Set(customers.map((c) => c.id));

  // Dedup against existing events by client-generated ID.
  const existingEvents = await db.usageEvent.findMany({
    where: { id: { in: parsed.data.events.map((e) => e.id) } },
    select: { id: true },
  });
  const existingIds = new Set(existingEvents.map((e) => e.id));

  const validEvents: typeof parsed.data.events = [];
  const rejected: { eventId: string; reason: string }[] = [];
  for (const event of parsed.data.events) {
    if (existingIds.has(event.id)) {
      // Already received — idempotent skip.
      continue;
    }
    const flag = flagByKey(event.feature);
    if (!flag) {
      rejected.push({ eventId: event.id, reason: `Unknown feature: ${event.feature}` });
      continue;
    }
    if (!flag.metered) {
      rejected.push({ eventId: event.id, reason: `Feature ${event.feature} is not metered` });
      continue;
    }
    if (!validCustomerIds.has(event.customerId)) {
      rejected.push({ eventId: event.id, reason: `Unknown customer: ${event.customerId}` });
      continue;
    }
    validEvents.push(event);
  }

  // Insert valid events into the append-only ledger.
  if (validEvents.length > 0) {
    await db.usageEvent.createMany({
      data: validEvents.map((e) => ({
        id: e.id,
        customerId: e.customerId,
        licenseId: e.licenseId ?? null,
        feature: e.feature,
        quantity: e.quantity,
        metadata: e.metadata ? JSON.stringify(e.metadata) : null,
        timestamp: new Date(e.timestamp),
      })),
    });
  }

  const result = {
    accepted: validEvents.length,
    rejected: rejected.length,
    rejectedDetails: rejected,
  };

  if (idempotencyKey) storeIdempotentResponse(`usage:${idempotencyKey}`, 200, result);

  return apiSuccess(result, { requestId });
}
