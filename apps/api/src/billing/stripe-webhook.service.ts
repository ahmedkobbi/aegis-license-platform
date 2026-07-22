import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.service.js';
import { WalletService } from './wallet.service.js';
import Stripe from 'stripe';

/**
 * Stripe webhook handler.
 *
 * Per master spec §8.4:
 *   "Stripe Checkout + Customer Portal integration; webhook handlers for
 *    customer.subscription.created/updated/deleted, invoice.payment_failed,
 *    etc., each mapped to a license-state transition."
 *
 * Per §8.4: "Idempotent webhook processing (store and check Stripe/NOWPayments
 * event IDs) — webhooks will be retried and will arrive out of order."
 *
 * Per §10: "Stripe webhook verification via the Stripe-Signature header."
 */

const STRIPE_EVENT_HANDLERS: Record<string, string> = {
  'customer.subscription.created': 'license.activated_by_stripe',
  'customer.subscription.updated': 'license.updated_by_stripe',
  'customer.subscription.deleted': 'license.revoked_by_stripe',
  'invoice.payment_failed': 'license.suspended_payment_failed',
  'invoice.payment_succeeded': 'license.reactivated_payment_success',
  'charge.refunded': 'license.refund_processed',
};

@Injectable()
export class StripeWebhookService {
  private readonly logger = new Logger(StripeWebhookService.name);
  private stripe: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly wallet: WalletService,
  ) {
    if (process.env.STRIPE_SECRET_KEY) {
      this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
        apiVersion: process.env.STRIPE_API_VERSION as Stripe.LatestApiVersion,
      });
    }
  }

  /**
   * Process a Stripe webhook event.
   * Verifies the signature, then dispatches to the appropriate handler.
   * Idempotent via Stripe event ID.
   */
  async handleWebhook(rawBody: string, signature: string, ip: string): Promise<{ received: boolean; handled: boolean }> {
    if (!this.stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
      this.logger.warn('Stripe not configured — skipping webhook');
      return { received: false, handled: false };
    }

    // Verify the signature.
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET,
      );
    } catch (e) {
      this.logger.error(`Stripe signature verification failed: ${(e as Error).message}`);
      throw new Error('Invalid Stripe signature');
    }

    // Idempotency check.
    const existing = await this.prisma.auditLog.findFirst({
      where: {
        action: STRIPE_EVENT_HANDLERS[event.type] ?? 'stripe.unhandled',
        metadata: { path: ['stripeEventId'], equals: event.id },
      },
    });
    if (existing) {
      this.logger.log(`Duplicate Stripe event ${event.id} — skipping`);
      return { received: true, handled: false };
    }

    // Dispatch.
    const handler = STRIPE_EVENT_HANDLERS[event.type];
    if (!handler) {
      this.logger.log(`Unhandled Stripe event type: ${event.type}`);
      return { received: true, handled: false };
    }

    // Map to license-state transition.
    const obj = event.data.object as any;
    const customer = await this.prisma.customer.findUnique({
      where: { stripeCustomerId: obj.customer },
      include: { licenses: true },
    });

    if (customer && customer.licenses[0]) {
      const newStatus = this.mapEventToLicenseStatus(event.type);
      if (newStatus) {
        await this.prisma.license.update({
          where: { id: customer.licenses[0].id },
          data: { status: newStatus },
        });
      }
    }

    await this.audit.log({
      actorId: null,
      action: handler,
      targetType: 'License',
      targetId: customer?.licenses[0]?.id ?? 'unknown',
      ip,
      metadata: { stripeEventId: event.id, stripeEventType: event.type },
    });

    return { received: true, handled: true };
  }

  private mapEventToLicenseStatus(eventType: string): string | null {
    switch (eventType) {
      case 'customer.subscription.created':
      case 'invoice.payment_succeeded':
        return 'ACTIVE';
      case 'customer.subscription.deleted':
        return 'REVOKED';
      case 'invoice.payment_failed':
        return 'SUSPENDED';
      default:
        return null;
    }
  }
}
