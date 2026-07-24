/**
 * Webhook Delivery Engine
 *
 * Per master spec §8.11: "Webhook delivery with automatic retries,
 * exponential backoff, and dead-letter queue."
 *
 * This engine:
 *   1. Picks up pending WebhookDelivery records
 *   2. Signs the payload with HMAC-SHA256
 *   3. Delivers via HTTP POST with timeout
 *   4. On failure: schedules retry with exponential backoff (1m, 5m, 30m, 2h, 12h)
 *   5. After 5 failed attempts: moves to dead_letter status
 *   6. Records full request/response for debugging
 *
 * The engine is designed to be called from:
 *   - A cron job (every 1 minute in production)
 *   - A queue worker (BullMQ in production)
 *   - Or inline (for immediate delivery)
 */

import { db } from './db';
import { createHmac } from 'node:crypto';
import { validateFetchUrl } from './security';

const MAX_ATTEMPTS = 5;
const BACKOFF_SCHEDULE_MS = [60_000, 300_000, 1_800_000, 7_200_000, 43_200_000]; // 1m, 5m, 30m, 2h, 12h
const DELIVERY_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BODY_SIZE = 4096; // truncate response body for storage

interface DeliveryResult {
  deliveryId: string;
  status: 'delivered' | 'failed' | 'retrying' | 'dead_letter';
  attempt: number;
  responseStatus?: number;
  responseTimeMs?: number;
  errorMessage?: string;
  nextRetryAt?: Date;
}

/**
 * Process all pending webhook deliveries.
 * Called by the cron job / queue worker.
 *
 * @param maxDeliveries — max deliveries to process per run (default 50)
 * @returns summary of processed deliveries
 */
export async function processPendingDeliveries(maxDeliveries = 50): Promise<{
  processed: number;
  delivered: number;
  failed: number;
  retried: number;
  deadLettered: number;
}> {
  // Find deliveries that are pending OR due for retry
  const now = new Date();
  const deliveries = await db.webhookDelivery.findMany({
    where: {
      OR: [
        { status: 'pending' },
        { status: 'retrying', nextRetryAt: { lte: now } },
      ],
    },
    include: {
      endpoint: true,
    },
    take: maxDeliveries,
    orderBy: { createdAt: 'asc' },
  });

  let delivered = 0;
  let failed = 0;
  let retried = 0;
  let deadLettered = 0;

  // Process deliveries concurrently (but limit concurrency to 10)
  const BATCH_SIZE = 10;
  for (let i = 0; i < deliveries.length; i += BATCH_SIZE) {
    const batch = deliveries.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((d) => deliverWebhook(d)),
    );

    for (const result of results) {
      if (result.status === 'fulfilled') {
        const r = result.value;
        if (r.status === 'delivered') delivered++;
        else if (r.status === 'failed') failed++;
        else if (r.status === 'retrying') retried++;
        else if (r.status === 'dead_letter') deadLettered++;
      } else {
        failed++;
      }
    }
  }

  return {
    processed: deliveries.length,
    delivered,
    failed,
    retried,
    deadLettered,
  };
}

/**
 * Deliver a single webhook.
 * Handles signing, HTTP POST, retry logic, and dead-lettering.
 */
async function deliverWebhook(delivery: any): Promise<DeliveryResult> {
  const endpoint = delivery.endpoint;
  const attempt = delivery.attempt;

  // Skip if endpoint is inactive
  if (!endpoint.active) {
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: { status: 'failed', errorMessage: 'Endpoint inactive' },
    });
    return { deliveryId: delivery.id, status: 'failed', attempt, errorMessage: 'Endpoint inactive' };
  }

  // SSRF defense — validate the endpoint URL on every delivery
  const safeUrl = validateFetchUrl(endpoint.url);
  if (!safeUrl) {
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: { status: 'failed', errorMessage: 'Endpoint URL failed SSRF validation' },
    });
    return { deliveryId: delivery.id, status: 'failed', attempt, errorMessage: 'SSRF blocked' };
  }

  // Sign the payload with HMAC-SHA256
  const signature = createHmac('sha256', endpoint.signingSecret)
    .update(delivery.payload)
    .digest('hex');

  const requestHeaders = {
    'content-type': 'application/json',
    'x-aegis-signature': `v1=${signature}`,
    'x-aegis-event': delivery.event,
    'x-aegis-delivery': delivery.id,
    'x-aegis-attempt': String(attempt),
  };

  // Store request headers for debugging
  await db.webhookDelivery.update({
    where: { id: delivery.id },
    data: { requestHeaders: JSON.stringify(requestHeaders) },
  });

  const startTime = Date.now();
  let responseStatus: number | null = null;
  let responseBody = '';
  let errorMessage: string | null = null;
  let success = false;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);

    const res = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: requestHeaders,
      body: delivery.payload,
      signal: controller.signal,
      redirect: 'error', // no redirect following (SSRF defense)
    });

    clearTimeout(timeout);
    responseStatus = res.status;
    responseBody = (await res.text()).slice(0, MAX_RESPONSE_BODY_SIZE);
    success = res.status >= 200 && res.status < 300;

    if (!success) {
      errorMessage = `HTTP ${res.status}`;
    }
  } catch (e) {
    errorMessage = (e as Error).name === 'AbortError'
      ? `Timeout after ${DELIVERY_TIMEOUT_MS}ms`
      : (e as Error).message;
  }

  const responseTimeMs = Date.now() - startTime;
  const nextAttempt = attempt + 1;

  // ── Determine next status ─────────────────────────────────────────────
  if (success) {
    // Delivered successfully
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'delivered',
        responseStatus: responseStatus ?? undefined,
        responseBody: responseBody ?? undefined,
        responseTimeMs: responseTimeMs ?? undefined,
        deliveredAt: new Date(),
        errorMessage: null,
      },
    });

    return { deliveryId: delivery.id, status: 'delivered', attempt, responseStatus: responseStatus ?? undefined, responseTimeMs: responseTimeMs ?? undefined };
  }

  // ── Failure — check if we should retry ────────────────────────────────
  if (nextAttempt >= MAX_ATTEMPTS) {
    // Max attempts reached — dead letter
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'dead_letter',
        responseStatus: responseStatus ?? undefined,
        responseBody: responseBody ?? undefined,
        responseTimeMs: responseTimeMs ?? undefined,
        errorMessage: errorMessage ?? undefined,
      },
    });

    // Also create a DeadLetterEntry for the DLQ view
    await db.deadLetterEntry.create({
      data: {
        endpointId: endpoint.id,
        endpointUrl: endpoint.url,
        signingSecret: endpoint.signingSecret,
        event: delivery.event,
        payload: delivery.payload,
        lastError: errorMessage ?? 'Unknown error',
        attempts: nextAttempt,
      },
    });

    return { deliveryId: delivery.id, status: 'dead_letter', attempt, responseStatus: responseStatus ?? undefined, responseTimeMs: responseTimeMs ?? undefined, errorMessage: errorMessage ?? undefined };
  }

  // ── Schedule retry with exponential backoff ───────────────────────────
  const backoffMs = BACKOFF_SCHEDULE_MS[nextAttempt - 1] ?? BACKOFF_SCHEDULE_MS[BACKOFF_SCHEDULE_MS.length - 1]!;
  const nextRetryAt = new Date(Date.now() + backoffMs);

  await db.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      status: 'retrying',
      attempt: nextAttempt,
      responseStatus: responseStatus ?? undefined,
      responseBody: responseBody ?? undefined,
      responseTimeMs: responseTimeMs ?? undefined,
      errorMessage: errorMessage ?? undefined,
      nextRetryAt,
    },
  });

  return { deliveryId: delivery.id, status: 'retrying', attempt: nextAttempt, responseStatus: responseStatus ?? undefined, responseTimeMs: responseTimeMs ?? undefined, errorMessage: errorMessage ?? undefined, nextRetryAt };
}

/**
 * Queue a new webhook delivery.
 * Called by the event system when an event needs to be delivered.
 *
 * @param endpointId — the webhook endpoint to deliver to
 * @param event — the event name (e.g., 'license.created')
 * @param payload — the event payload (will be JSON-stringified)
 */
export async function queueDelivery(
  endpointId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<string> {
  const payloadStr = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    data: payload,
  });

  const delivery = await db.webhookDelivery.create({
    data: {
      endpointId,
      event,
      payload: payloadStr,
      status: 'pending',
      attempt: 1,
    },
  });

  return delivery.id;
}

/**
 * Replay a delivery (reset it to pending for re-processing).
 * Used by the admin "replay" button in the webhook timeline.
 */
export async function replayDelivery(deliveryId: string): Promise<void> {
  await db.webhookDelivery.update({
    where: { id: deliveryId },
    data: {
      status: 'pending',
      attempt: 1,
      errorMessage: null,
      nextRetryAt: null,
      responseStatus: null,
      responseBody: null,
      responseTimeMs: null,
    },
  });
}
