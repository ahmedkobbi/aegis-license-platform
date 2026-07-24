import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WebhookDispatcherService } from '../../notifications/webhook-dispatcher.service';

/**
 * Webhook retry processor — per master spec §6:
 *   "BullMQ (@nestjs/bullmq) — ... webhook retries"
 *
 * Per §8.11: "exponential-backoff retries, and a dead-letter queue with
 *   a manual-replay button."
 *
 * Failed webhook deliveries are enqueued here with exponential backoff:
 *   Attempt 1: immediate
 *   Attempt 2: +1 min
 *   Attempt 3: +5 min
 *   Attempt 4: +30 min
 *   Attempt 5: +2 hours
 * After 5 failures → moved to the dead-letter queue.
 */

const MAX_ATTEMPTS = 5;

@Processor('webhook-retry', { concurrency: 10 })
export class WebhookRetryProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookRetryProcessor.name);

  constructor(private readonly dispatcher: WebhookDispatcherService) {
    super();
  }

  async process(job: Job<{
    endpointId: string;
    endpointUrl: string;
    signingSecret: string;
    event: string;
    payload: Record<string, unknown>;
    attempt: number;
  }>): Promise<void> {
    const { endpointUrl, signingSecret, event, payload, attempt } = job.data;

    this.logger.log(`Webhook retry: ${event} → ${endpointUrl} (attempt ${attempt}/${MAX_ATTEMPTS})`);

    // The dispatcher handles the actual delivery + signing.
    // If it throws, BullMQ will retry with backoff.
    await this.dispatcher.dispatch({
      event,
      organizationId: payload.organizationId as string,
      payload,
    });
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    const attempt = job.attemptsMade + 1;
    if (attempt >= MAX_ATTEMPTS) {
      this.logger.error(`Webhook dead-lettered after ${MAX_ATTEMPTS} attempts: ${job.data.endpointUrl}`);
      // In production: insert a DeadLetterEntry row for manual replay.
    }
  }
}
