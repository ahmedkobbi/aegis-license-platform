import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getClientIp, getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-middleware';
import { usageEvents, flagByKey } from '@/lib/entitlements';
import { customers } from '@/lib/mock-data';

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
  metadata: z.record(z.unknown()).optional(),
  timestamp: z.string().datetime().or(z.string().min(1)), // ISO or any parseable
});

const ReportSchema = z.object({
  events: z.array(UsageEventSchema).min(1).max(500), // max 500 events per batch
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rlConfig = getRateLimitConfig('POST', '/v1/usage/report');
  const rl = checkRateLimit(`rl:usage:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  // Idempotency — if the same batch is retried, return the cached result.
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey) {
    const cached = getIdempotentResponse(`usage:${idempotencyKey}`);
    if (cached) return apiSuccess(cached, { requestId });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = ReportSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  // Validate each event — reject if the feature isn't a known metered flag.
  const validEvents: typeof parsed.data.events = [];
  const rejected: { eventId: string; reason: string }[] = [];
  for (const event of parsed.data.events) {
    const flag = flagByKey(event.feature);
    if (!flag) {
      rejected.push({ eventId: event.id, reason: `Unknown feature: ${event.feature}` });
      continue;
    }
    if (!flag.metered) {
      rejected.push({ eventId: event.id, reason: `Feature ${event.feature} is not metered` });
      continue;
    }
    const customer = customers.find((c) => c.id === event.customerId);
    if (!customer) {
      rejected.push({ eventId: event.id, reason: `Unknown customer: ${event.customerId}` });
      continue;
    }
    // Dedup — skip events we've already received (by client-generated ID).
    if (!usageEvents.some((e) => e.id === event.id)) {
      validEvents.push(event);
    }
  }

  // Append valid events to the ledger.
  for (const event of validEvents) {
    usageEvents.push({
      id: event.id,
      customerId: event.customerId,
      licenseId: event.licenseId ?? null,
      feature: event.feature,
      quantity: event.quantity,
      metadata: event.metadata ?? null,
      timestamp: event.timestamp,
    });
  }

  const result = {
    accepted: validEvents.length,
    rejected: rejected.length,
    rejectedDetails: rejected,
  };

  if (idempotencyKey) storeIdempotentResponse(`usage:${idempotencyKey}`, result);

  return apiSuccess(result, { requestId });
}
