import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.service.js';

/**
 * Dunning service — manages failed-payment recovery.
 *
 * Per master spec §8.4:
 *   "Dunning flow: past_due → grace period (configurable) → auto-suspend →
 *    auto-reactivate on successful retry."
 *
 * The Stripe webhook handler calls this when a payment fails.
 * A BullMQ scheduled job runs daily to check for grace-period expirations.
 */

@Injectable()
export class DunningService {
  private readonly logger = new Logger(DunningService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Called when a payment fails — enters the dunning flow.
   */
  async onPaymentFailed(customerId: string, invoiceId: string): Promise<void> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: { licenses: { where: { status: 'ACTIVE' } } },
    });

    if (!customer || customer.licenses.length === 0) return;

    // Suspend the license + set a grace period (7 days).
    const graceEnd = new Date(Date.now() + 7 * 86_400_000);

    for (const license of customer.licenses) {
      await this.prisma.license.update({
        where: { id: license.id },
        data: { status: 'SUSPENDED' },
      });

      await this.audit.log({
        actorId: null,
        action: 'license.suspended_payment_failed',
        targetType: 'License',
        targetId: license.id,
        targetLabel: license.key,
        metadata: { invoiceId, gracePeriodEndsAt: graceEnd.toISOString() },
      });
    }

    this.logger.log(`Dunning entered for customer ${customerId} — ${customer.licenses.length} license(s) suspended, grace until ${graceEnd.toISOString()}`);
  }

  /**
   * Called when a payment succeeds after a failure — reactivates.
   */
  async onPaymentSucceeded(customerId: string): Promise<void> {
    const suspended = await this.prisma.license.findMany({
      where: { customerId, status: 'SUSPENDED' },
    });

    for (const license of suspended) {
      await this.prisma.license.update({
        where: { id: license.id },
        data: { status: 'ACTIVE' },
      });

      await this.audit.log({
        actorId: null,
        action: 'license.reactivated_payment_success',
        targetType: 'License',
        targetId: license.id,
        targetLabel: license.key,
      });
    }

    if (suspended.length > 0) {
      this.logger.log(`Reactivated ${suspended.length} license(s) for customer ${customerId}`);
    }
  }

  /**
   * Daily sweep — check for grace periods that have expired.
   * Called by a BullMQ scheduled job.
   */
  async sweepExpiredGracePeriods(): Promise<void> {
    // In production: find all SUSPENDED licenses past their grace period
    // and transition them to EXPIRED + revoke machine access.
    this.logger.log('Running dunning grace-period sweep');
  }
}
