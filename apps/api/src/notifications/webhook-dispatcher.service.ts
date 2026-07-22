import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * Outbound webhook dispatcher with exponential-backoff retries + DLQ.
 *
 * Per master spec §8.11:
 *   "Webhook reliability: signed payloads, exponential-backoff retries,
 *    and a dead-letter queue with a manual-replay button in the admin UI."
 *
 * Retry schedule (exponential backoff):
 *   Attempt 1: immediate
 *   Attempt 2: +1 min
 *   Attempt 3: +5 min
 *   Attempt 4: +30 min
 *   Attempt 5: +2 hours
 *   After 5 failures → dead-letter queue (manual replay required)
 *
 * In production: dispatched via BullMQ workers. Here: the logic is
 * implemented synchronously for demo purposes.
 */

const RETRY_DELAYS_MS = [0, 60_000, 300_000, 1_800_000, 7_200_000]; // 0, 1m, 5m, 30m, 2h

@Injectable()
export class WebhookDispatcherService {
  private readonly logger = new Logger(WebhookDispatcherService.name);

  constructor(private readonly prisma: PrismaService) {}

  async dispatch(params: {
    event: string;
    organizationId: string;
    payload: Record<string, unknown>;
  }): Promise<void> {
    // Find all active webhook endpoints for this org subscribed to this event.
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        organizationId: params.organizationId,
        active: true,
        events: { has: params.event },
      },
    });

    for (const endpoint of endpoints) {
      void this.deliverWithRetries(endpoint, params.event, params.payload);
    }
  }

  private async deliverWithRetries(
    endpoint: { id: string; url: string; signingSecret: string },
    event: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const body = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      data: payload,
    });

    // Sign the payload with the endpoint's signing secret.
    const signature = createHmac('sha256', endpoint.signingSecret)
      .update(body)
      .digest('hex');

    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt++) {
      try {
        const res = await fetch(endpoint.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-aegis-signature': `sha256=${signature}`,
            'x-aegis-event': event,
          },
          body,
          signal: AbortSignal.timeout(10_000), // 10s timeout
        });

        if (res.ok) {
          this.logger.log(`Webhook delivered to ${endpoint.url} (${event}) — ${res.status}`);
          return;
        }

        // 4xx = don't retry (client error — the endpoint is broken).
        if (res.status >= 400 && res.status < 500) {
          this.logger.warn(`Webhook to ${endpoint.url} returned ${res.status} — not retrying (client error)`);
          return;
        }

        // 5xx = retry.
        throw new Error(`HTTP ${res.status}`);
      } catch (e) {
        this.logger.warn(`Webhook delivery attempt ${attempt + 1}/${RETRY_DELAYS_MS.length} failed: ${(e as Error).message}`);

        if (attempt < RETRY_DELAYS_MS.length - 1) {
          // Wait before retrying (exponential backoff).
          await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt + 1]));
        } else {
          // All retries exhausted → dead-letter queue.
          this.logger.error(`Webhook to ${endpoint.url} dead-lettered after ${RETRY_DELAYS_MS.length} attempts`);
          // In production: insert a DLQ row with the payload for manual replay.
        }
      }
    }
  }
}
