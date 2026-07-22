import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * Usage service — metered usage tracking + rollups.
 *
 * Per master spec §8.2: "entitlements JSON blob (feature flags + numeric
 * limits)." This service enforces those limits.
 *
 * The SDK reports usage via POST /v1/usage/report (batched, idempotent).
 * The server aggregates into UsageRollup rows per customer × feature × period.
 *
 * Per §8.11: "Usage rollups (daily active licenses/machines) computed via
 * a BullMQ scheduled job."
 */

@Injectable()
export class UsageService {
  private readonly logger = new Logger(UsageService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Report a batch of usage events from the SDK.
   * Idempotent via client-generated event IDs.
   */
  async reportBatch(events: Array<{
    id: string;
    customerId: string;
    licenseId?: string;
    feature: string;
    quantity: number;
    metadata?: Record<string, unknown>;
    timestamp: string;
  }>): Promise<{ accepted: number; rejected: number; rejectedDetails: Array<{ eventId: string; reason: string }> }> {
    const rejected: Array<{ eventId: string; reason: string }> = [];
    const accepted: typeof events = [];

    for (const event of events) {
      // Verify the feature is a known metered flag.
      const flag = await this.prisma.featureFlag.findUnique({ where: { key: event.feature } });
      if (!flag) {
        rejected.push({ eventId: event.id, reason: `Unknown feature: ${event.feature}` });
        continue;
      }
      if (!flag.metered) {
        rejected.push({ eventId: event.id, reason: `Feature ${event.feature} is not metered` });
        continue;
      }

      // Dedup — skip events we've already received.
      const existing = await this.prisma.usageEvent.findUnique({ where: { id: event.id } });
      if (existing) continue;

      accepted.push(event);
    }

    // Batch insert.
    if (accepted.length > 0) {
      await this.prisma.usageEvent.createMany({
        data: accepted.map((e) => ({
          id: e.id,
          customerId: e.customerId,
          licenseId: e.licenseId ?? null,
          feature: e.feature,
          quantity: e.quantity,
          metadata: e.metadata ?? undefined,
          timestamp: new Date(e.timestamp),
        })),
        skipDuplicates: true,
      });
    }

    return { accepted: accepted.length, rejected: rejected.length, rejectedDetails: rejected };
  }

  /**
   * Get current-period usage for a customer × feature.
   */
  async getCurrentUsage(customerId: string, feature: string): Promise<{
    current: number;
    limit: number | null;
    percentage: number | null;
    state: 'normal' | 'approaching' | 'warning' | 'exceeded';
  }> {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key: feature } });
    if (!flag || !flag.metered) {
      return { current: 0, limit: null, percentage: null, state: 'normal' };
    }

    // Compute period start.
    const periodStart = this.getPeriodStart(flag.resetPeriod ?? 'MONTHLY');

    const result = await this.prisma.usageEvent.aggregate({
      where: {
        customerId,
        feature,
        timestamp: { gte: periodStart },
      },
      _sum: { quantity: true },
    });

    const current = result._sum.quantity ?? 0;
    const limit = typeof flag.defaultValue === 'number' ? flag.defaultValue : null;
    const percentage = limit !== null ? (current / limit) * 100 : null;

    let state: 'normal' | 'approaching' | 'warning' | 'exceeded' = 'normal';
    if (percentage !== null) {
      if (percentage >= 100) state = 'exceeded';
      else if (percentage >= 90) state = 'warning';
      else if (percentage >= 80) state = 'approaching';
    }

    return { current, limit, percentage, state };
  }

  private getPeriodStart(resetPeriod: string): Date {
    const now = new Date();
    switch (resetPeriod) {
      case 'DAILY':
        return new Date(now.toISOString().slice(0, 10));
      case 'MONTHLY':
        return new Date(now.getFullYear(), now.getMonth(), 1);
      case 'YEARLY':
        return new Date(now.getFullYear(), 0, 1);
      default:
        return new Date(0); // cumulative
    }
  }
}
