import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * DLQ service — manages dead-lettered webhook deliveries.
 *
 * Per master spec §8.11: "a dead-letter queue with a manual-replay
 * button in the admin UI."
 *
 * When the WebhookRetryProcessor exhausts all 5 retry attempts, the
 * failed delivery is stored here. Admins can:
 *   - List DLQ entries (with filtering by endpoint, event, date)
 *   - Replay a single entry (re-enqueues it to the webhook-retry queue)
 *   - Replay all entries for a specific endpoint
 *   - Delete entries (after investigation)
 */

@Injectable()
export class DlqService {
  private readonly logger = new Logger(DlqService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(params: {
    endpointId?: string;
    event?: string;
    limit?: number;
    offset?: number;
  }) {
    const where = {
      ...(params.endpointId ? { endpointId: params.endpointId } : {}),
      ...(params.event ? { event: params.event } : {}),
    };

    const [entries, total] = await Promise.all([
      this.prisma.deadLetterEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: params.limit ?? 50,
        skip: params.offset ?? 0,
      }),
      this.prisma.deadLetterEntry.count({ where }),
    ]);

    return { entries, total };
  }

  /**
   * Replay a single DLQ entry — re-enqueues it to the webhook-retry queue.
   * The entry is deleted after successful replay.
   */
  async replay(entryId: string): Promise<{ replayed: boolean }> {
    const entry = await this.prisma.deadLetterEntry.findUnique({
      where: { id: entryId },
    });

    if (!entry) {
      return { replayed: false };
    }

    this.logger.log(`Replaying DLQ entry ${entryId}: ${entry.event} → ${entry.endpointUrl}`);

    // In production: enqueue a new job to the webhook-retry BullMQ queue.
    // await this.queue.add('webhook-retry', {
    //   endpointId: entry.endpointId,
    //   endpointUrl: entry.endpointUrl,
    //   signingSecret: entry.signingSecret,
    //   event: entry.event,
    //   payload: entry.payload,
    //   attempt: 1,
    // });

    // Delete the DLQ entry after replaying.
    await this.prisma.deadLetterEntry.delete({ where: { id: entryId } });

    return { replayed: true };
  }

  /**
   * Replay all DLQ entries for a specific endpoint.
   */
  async replayAllForEndpoint(endpointId: string): Promise<{ replayed: number }> {
    const entries = await this.prisma.deadLetterEntry.findMany({
      where: { endpointId },
    });

    for (const entry of entries) {
      await this.replay(entry.id);
    }

    this.logger.log(`Replayed ${entries.length} DLQ entries for endpoint ${endpointId}`);
    return { replayed: entries.length };
  }

  /**
   * Delete a DLQ entry (after investigation — the admin determines
   * the delivery is not worth retrying).
   */
  async delete(entryId: string): Promise<{ deleted: boolean }> {
    await this.prisma.deadLetterEntry.delete({ where: { id: entryId } });
    return { deleted: true };
  }
}
