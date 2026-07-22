import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ExpirySweepProcessor } from './processors/expiry-sweep.processor.js';
import { WebhookRetryProcessor } from './processors/webhook-retry.processor.js';
import { EmailDispatchProcessor } from './processors/email-dispatch.processor.js';
import { UsageRollupProcessor } from './processors/usage-rollup.processor.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

/**
 * Queues module — registers all BullMQ queues + processors.
 *
 * Per master spec §6: "BullMQ (@nestjs/bullmq) — expiry sweeps, webhook
 * retries, email dispatch, usage rollups."
 *
 * Four queues, each with its own processor:
 *   - expiry-sweep: daily license expiry + grace-period sweep
 *   - webhook-retry: exponential-backoff outbound webhook retries
 *   - email-dispatch: transactional email sending
 *   - usage-rollup: hourly usage aggregation
 */

@Module({
  imports: [
    BullModule.registerQueue(
      { name: 'expiry-sweep' },
      { name: 'webhook-retry' },
      { name: 'email-dispatch' },
      { name: 'usage-rollup' },
    ),
    NotificationsModule,
  ],
  providers: [
    ExpirySweepProcessor,
    WebhookRetryProcessor,
    EmailDispatchProcessor,
    UsageRollupProcessor,
  ],
  exports: [BullModule],
})
export class QueuesModule {}
