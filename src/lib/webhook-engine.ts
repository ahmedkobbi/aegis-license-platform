/**
 * Webhook delivery engine — enqueue + worker + retry logic.
 *
 * Per master spec §8.4: "Webhook delivery with retries + exponential
 * backoff (max 24h retention)."
 *
 * ARCHITECTURE:
 *   1. `enqueueWebhookDelivery` — called by mutation routes (license
 *      issue, wallet credit, etc.) to schedule a delivery. Doesn't
 *      actually send — just inserts a PENDING row. This keeps the
 *      mutation fast (no HTTP latency) and decouples "happened" from
 *      "delivered".
 *   2. `processWebhookQueue` — the worker. Picks up PENDING + RETRYING
 *      rows whose `nextAttemptAt` has passed, sends the HTTP request,
 *      and updates the row based on the response. Designed to be
 *      called from a cron route (/api/v1/cron/webhooks) every 30s.
 *   3. Exponential backoff: 30s, 1m, 5m, 15m, 1h, 4h, 12h, 24h.
 *      After `maxAttempts` (default 8), the row is marked DEAD.
 *   4. Dead-letter handling: 4xx responses are FAILED immediately
 *      (no retry — the endpoint is rejecting us, retrying won't help).
 *      5xx + timeouts go to RETRYING. Network errors also RETRYING.
 *
 * SECURITY:
 *   - Each delivery is signed with the endpoint's signingSecret
 *     (HMAC-SHA256). The endpoint MUST verify the signature.
 *   - The signingSecret is never logged.
 *   - Response bodies are truncated to 4KB (prevents DB bloat + leaks
 *     of large error pages).
 *   - The worker is idempotent — picking up the same row twice is
 *     safe (status transitions are conditional).
 */

import { db } from './db';
import { createHmac } from 'node:crypto';

// Exponential backoff schedule (seconds). 8 attempts = ~17h total span.
const BACKOFF_SECONDS = [30, 60, 300, 900, 3600, 14400, 43200, 86400];

// Max response body we'll store (4KB — enough for debugging, not enough
// to bloat the DB if the endpoint returns a huge HTML error page).
const MAX_BODY_STORE = 4096;

export interface EnqueueInput {
  endpointId: string;
  organizationId: string;
  event: string;          // e.g. 'license.activated'
  payload: unknown;       // will be JSON-stringified
}

/**
 * Enqueue a webhook delivery. Called by mutation routes after a
 * successful commit. Doesn't block on HTTP — just inserts a PENDING row.
 *
 * The signature is computed here (not at delivery time) so the payload
 * is byte-identical to what the endpoint receives. We sign the raw
 * JSON string, not the parsed object.
 */
export async function enqueueWebhookDelivery(input: EnqueueInput): Promise<string> {
  const endpoint = await db.webhookEndpoint.findUnique({
    where: { id: input.endpointId },
    select: { id: true, signingSecret: true, events: true, active: true },
  });
  if (!endpoint || !endpoint.active) {
    // Inactive or deleted endpoint — silently skip. Not an error.
    return '';
  }
  // Filter: does this endpoint subscribe to this event?
  // `events` is stored as a JSON array string.
  let subscribed: string[] = [];
  try {
    subscribed = JSON.parse(endpoint.events);
  } catch {
    subscribed = [];
  }
  if (subscribed.length > 0 && !subscribed.includes(input.event) && !subscribed.includes('*')) {
    return '';
  }

  const payloadStr = JSON.stringify({
    event: input.event,
    data: input.payload,
    timestamp: new Date().toISOString(),
  });
  const signature = createHmac('sha256', endpoint.signingSecret)
    .update(payloadStr)
    .digest('hex');

  const delivery = await db.webhookDelivery.create({
    data: {
      endpointId: input.endpointId,
      organizationId: input.organizationId,
      event: input.event,
      payload: payloadStr,
      signature,
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 8,
      nextAttemptAt: new Date(),
    },
    select: { id: true },
  });
  return delivery.id;
}

/**
 * Process the webhook queue — pick up due rows and deliver them.
 *
 * BATCH SIZE: 25 rows per invocation. The cron route calls this
 * every 30s; with 25 rows/batch and a 10s timeout per delivery,
 * we can sustain ~50 deliveries/min, which is plenty for this
 * system's event volume.
 *
 * CONCURRENCY: each delivery is awaited sequentially. We could
 * parallelize with Promise.all, but sequential is safer for the
 * SQLite dev DB (no write contention) and simpler to reason about.
 *
 * STATUS TRANSITIONS (atomic via updateMany with where.status check):
 *   PENDING  → IN_FLIGHT  (claim)
 *   IN_FLIGHT→ DELIVERED  (2xx)
 *   IN_FLIGHT→ RETRYING   (5xx/timeout/network) + nextAttemptAt set
 *   IN_FLIGHT→ FAILED     (4xx — dead-letter immediately)
 *   IN_FLIGHT→ DEAD       (attempts >= maxAttempts)
 *
 * Returns a summary so the cron route can log it.
 */
export interface ProcessResult {
  claimed: number;
  delivered: number;
  retried: number;
  failed: number;
  dead: number;
  errors: string[];
}

export async function processWebhookQueue(batchSize = 25): Promise<ProcessResult> {
  const result: ProcessResult = {
    claimed: 0,
    delivered: 0,
    retried: 0,
    failed: 0,
    dead: 0,
    errors: [],
  };

  // Find due rows: PENDING or RETRYING, with nextAttemptAt <= now.
  const now = new Date();
  const due = await db.webhookDelivery.findMany({
    where: {
      OR: [
        { status: 'PENDING' },
        { status: 'RETRYING', nextAttemptAt: { lte: now } },
      ],
    },
    take: batchSize,
    orderBy: { nextAttemptAt: 'asc' },
    select: {
      id: true,
      endpointId: true,
      event: true,
      payload: true,
      signature: true,
      attempts: true,
      maxAttempts: true,
    },
  });

  for (const delivery of due) {
    // Atomically claim: only transition if still PENDING/RETRYING.
    // This prevents double-delivery if two workers race.
    const claimed = await db.webhookDelivery.updateMany({
      where: {
        id: delivery.id,
        OR: [
          { status: 'PENDING' },
          { status: 'RETRYING', nextAttemptAt: { lte: now } },
        ],
      },
      data: { status: 'IN_FLIGHT' },
    });
    if (claimed.count === 0) continue; // someone else got it
    result.claimed++;

    // Load the endpoint (URL + secret) at delivery time — the endpoint
    // may have been updated since enqueue.
    const endpoint = await db.webhookEndpoint.findUnique({
      where: { id: delivery.endpointId },
      select: { url: true, active: true },
    });
    if (!endpoint || !endpoint.active) {
      // Endpoint gone or deactivated — dead-letter.
      await db.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'DEAD',
          lastError: 'Endpoint inactive or deleted',
          attempts: delivery.attempts + 1,
        },
      });
      result.dead++;
      continue;
    }

    // Send the request with a 10s timeout.
    const newAttempts = delivery.attempts + 1;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const startedAt = Date.now();

    try {
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Aegis-Signature': `sha256=${delivery.signature}`,
          'X-Aegis-Event': delivery.event,
          'X-Aegis-Delivery': delivery.id,
          'User-Agent': 'Aegis-Webhook/1.0',
        },
        body: delivery.payload,
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const elapsedMs = Date.now() - startedAt;
      const bodyText = await res.text().catch(() => '');
      const bodyTrunc = bodyText.slice(0, MAX_BODY_STORE);

      // 2xx = delivered
      if (res.status >= 200 && res.status < 300) {
        await db.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: 'DELIVERED',
            attempts: newAttempts,
            lastResponseCode: res.status,
            lastResponseBody: bodyTrunc,
            deliveredAt: new Date(),
          },
        });
        result.delivered++;
        continue;
      }

      // 4xx = client error — dead-letter immediately (retrying won't help).
      // 3xx = unexpected (we don't follow redirects) — treat as failure.
      if (res.status >= 300 && res.status < 500) {
        await db.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: 'FAILED',
            attempts: newAttempts,
            lastResponseCode: res.status,
            lastResponseBody: bodyTrunc,
            lastError: `Client error: ${res.status}`,
          },
        });
        result.failed++;
        continue;
      }

      // 5xx = server error — retry with backoff.
      await scheduleRetry(
        delivery.id,
        newAttempts,
        delivery.maxAttempts,
        res.status,
        bodyTrunc,
        `Server error: ${res.status}`,
      );
      result.retried++;
    } catch (err) {
      clearTimeout(timeout);
      const errorMessage = err instanceof Error ? err.message : String(err);
      // Network error / timeout — retry with backoff.
      await scheduleRetry(
        delivery.id,
        newAttempts,
        delivery.maxAttempts,
        null,
        null,
        errorMessage,
      );
      result.retried++;
      result.errors.push(`${delivery.id}: ${errorMessage}`);
    }
  }

  return result;
}

/**
 * Schedule a retry attempt with exponential backoff. If max attempts
 * is exceeded, mark the row DEAD.
 */
async function scheduleRetry(
  deliveryId: string,
  attempts: number,
  maxAttempts: number,
  responseCode: number | null,
  responseBody: string | null,
  error: string,
): Promise<void> {
  if (attempts >= maxAttempts) {
    // Dead-letter.
    await db.webhookDelivery.update({
      where: { id: deliveryId },
      data: {
        status: 'DEAD',
        attempts,
        lastResponseCode: responseCode,
        lastResponseBody: responseBody,
        lastError: `Max attempts (${maxAttempts}) exceeded. Last: ${error}`,
      },
    });
    return;
  }
  // Exponential backoff: 30s, 1m, 5m, 15m, 1h, 4h, 12h, 24h.
  const backoffIndex = Math.min(attempts - 1, BACKOFF_SECONDS.length - 1);
  const delaySec = BACKOFF_SECONDS[backoffIndex]!;
  const nextAttemptAt = new Date(Date.now() + delaySec * 1000);

  await db.webhookDelivery.update({
    where: { id: deliveryId },
    data: {
      status: 'RETRYING',
      attempts,
      nextAttemptAt,
      lastResponseCode: responseCode,
      lastResponseBody: responseBody,
      lastError: error,
    },
  });
}

/**
 * Stats summary — used by the /api/v1/webhooks/deliveries endpoint
 * to render a per-endpoint health panel.
 */
export async function getDeliveryStats(endpointId?: string) {
  const where = endpointId ? { endpointId } : {};
  const grouped = await db.webhookDelivery.groupBy({
    by: ['status'],
    where,
    _count: true,
  });
  const stats: Record<string, number> = {};
  for (const g of grouped) {
    stats[g.status] = g._count;
  }
  return {
    pending: stats.PENDING ?? 0,
    inFlight: stats.IN_FLIGHT ?? 0,
    delivered: stats.DELIVERED ?? 0,
    retrying: stats.RETRYING ?? 0,
    failed: stats.FAILED ?? 0,
    dead: stats.DEAD ?? 0,
    total: Object.values(stats).reduce((a, b) => a + b, 0),
  };
}
