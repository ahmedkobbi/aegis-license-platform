import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';
import { DlqController } from './dlq.controller.js';
import { DlqService } from './dlq.service.js';

/**
 * Dead-letter queue module — per master spec §8.11:
 *   "Webhook reliability: signed payloads, exponential-backoff retries,
 *    and a dead-letter queue with a manual-replay button in the admin UI."
 *
 * When a webhook delivery exhausts all retries, it's moved to the DLQ.
 * Admins can view DLQ entries and manually replay them from the UI.
 */

@Module({
  controllers: [DlqController],
  providers: [DlqService],
  exports: [DlqService],
})
export class DlqModule {}
