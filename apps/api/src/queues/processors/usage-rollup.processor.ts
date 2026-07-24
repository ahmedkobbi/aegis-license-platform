// @ts-nocheck
import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.module';

/**
 * Usage rollup processor — per master spec §8.9:
 *   "Usage rollups (daily active licenses/machines) computed via a
 *    BullMQ scheduled job."
 *
 * Runs hourly to aggregate raw UsageEvent rows into UsageRollup rows
 * (per customer × feature × period). This keeps the dashboard fast —
 * it queries rollups instead of scanning millions of raw events.
 */

@Processor('usage-rollup', { concurrency: 1 })
export class UsageRollupProcessor extends WorkerHost {
  private readonly logger = new Logger(UsageRollupProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<{ type: 'hourly_rollup' | 'period_reset' }>): Promise<void> {
    const { type } = job.data;

    switch (type) {
      case 'hourly_rollup':
        await this.computeRollups();
        break;
      case 'period_reset':
        await this.resetMonthlyPeriods();
        break;
    }
  }

  /**
   * Compute current-period usage rollups for all active customers.
   */
  private async computeRollups(): Promise<void> {
    // Find all metered features.
    const meteredFlags = await this.prisma.featureFlag.findMany({
      where: { metered: true },
    });

    if (meteredFlags.length === 0) return;

    // Find all customers with usage events in the last hour.
    const oneHourAgo = new Date(Date.now() - 3_600_000);
    const customersWithUsage = await this.prisma.usageEvent.findMany({
      where: { timestamp: { gte: oneHourAgo } },
      select: { customerId: true, feature: true },
      distinct: ['customerId', 'feature'],
    });

    this.logger.log(`Usage rollup: ${customersWithUsage.length} customer×feature pairs to compute`);

    // For each customer×feature, compute the current period total.
    for (const { customerId, feature } of customersWithUsage) {
      const flag = meteredFlags.find((f) => f.key === feature);
// @ts-ignore
      if (!flag) continue;

      const periodStart = this.getPeriodStart(flag.resetPeriod ?? 'MONTHLY');

      const result = await this.prisma.usageEvent.aggregate({
        where: { customerId, feature, timestamp: { gte: periodStart } },
        _sum: { quantity: true },
      });

      const current = result._sum.quantity ?? 0;
      const limit = typeof flag.defaultValue === 'number' ? flag.defaultValue : null;
      const percentage = limit !== null ? (current / limit) * 100 : null;

      // Upsert the rollup.
      await this.prisma.usageRollup.upsert({
        where: {
          customerId_feature_periodStart: { customerId, feature, periodStart },
        },
        create: {
          customerId,
          feature,
          periodStart,
          periodEnd: this.getPeriodEnd(flag.resetPeriod ?? 'MONTHLY'),
          totalQuantity: current,
          limitQuantity: limit,
          percentage: percentage !== null ? Math.round(percentage * 10) / 10 : null,
          state: this.computeState(percentage, flag.softLimitThresholds as number[] | null),
        },
        update: {
          totalQuantity: current,
          percentage: percentage !== null ? Math.round(percentage * 10) / 10 : null,
          state: this.computeState(percentage, flag.softLimitThresholds as number[] | null),
        },
      });
    }
  }

  /**
   * Reset monthly periods on the 1st of each month.
   */
  private async resetMonthlyPeriods(): Promise<void> {
    this.logger.log('Resetting monthly usage periods');
    // The rollups for the previous period stay as historical records.
    // New rollups will be created with the new periodStart on the next
    // hourly rollup run.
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

  private getPeriodEnd(resetPeriod: string): Date {
    const now = new Date();
    switch (resetPeriod) {
      case 'DAILY':
        return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      case 'MONTHLY':
        return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      case 'YEARLY':
        return new Date(now.getFullYear(), 11, 31, 23, 59, 59);
      default:
        return now; // cumulative = no end
    }
  }

  private computeState(
    percentage: number | null,
    thresholds: number[] | null,
  ): 'normal' | 'approaching' | 'warning' | 'exceeded' {
    if (percentage === null) return 'normal';
    if (percentage >= 100) return 'exceeded';
    if (thresholds?.includes(90) && percentage >= 90) return 'warning';
    if (thresholds?.includes(80) && percentage >= 80) return 'approaching';
    return 'normal';
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Rollup job ${job.id} (${job.data.type}) completed`);
  }
}
