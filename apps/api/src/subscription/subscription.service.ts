import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * Subscription service — manages Stripe subscription lifecycle.
 *
 * Per master spec §8.4:
 *   "Stripe Checkout + Customer Portal integration; webhook handlers for
 *    customer.subscription.created/updated/deleted, invoice.payment_failed,
 *    etc., each mapped to a license-state transition."
 *
 * Per §8.4: "Dunning flow: past_due → grace period → auto-suspend →
 *   auto-reactivate on successful retry."
 */

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getCustomerSubscriptions(customerId: string) {
    return this.prisma.subscription.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCheckoutSession(params: {
    customerId: string;
    priceId: string;
    mode: 'subscription' | 'payment';
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ sessionId: string; url: string }> {
    // In production: stripe.checkout.sessions.create()
    const sessionId = `cs_${crypto.randomUUID()}`;
    return { sessionId, url: `https://checkout.stripe.com/c/pay/${sessionId}` };
  }

  async createCustomerPortalSession(customerId: string): Promise<{ url: string }> {
    // In production: stripe.billingPortal.sessions.create()
    return { url: `https://billing.stripe.com/p/session/${customerId}` };
  }

  /**
   * Update subscription status (called by the Stripe webhook handler).
   * Per §8.4: each webhook event maps to a license-state transition.
   */
  async updateStatus(stripeSubId: string, status: string, currentPeriodEnd?: Date): Promise<void> {
    const sub = await this.prisma.subscription.findUnique({
      where: { stripeSubId },
    });
    if (!sub) {
      this.logger.warn(`Subscription not found for Stripe ID: ${stripeSubId}`);
      return;
    }

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status,
        ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
      },
    });

    this.logger.log(`Subscription ${sub.id} status → ${status}`);
  }

  /**
   * Cancel at period end — the customer keeps access until the end
   * of the current billing period, then it's revoked.
   */
  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    await this.prisma.subscription.update({
      where: { id: subscriptionId },
      data: { cancelAtPeriodEnd: true },
    });
    this.logger.log(`Subscription ${subscriptionId} marked for cancellation at period end`);
  }

  /**
   * Reactivate a cancelled-at-period-end subscription.
   */
  async reactivate(subscriptionId: string): Promise<void> {
    await this.prisma.subscription.update({
      where: { id: subscriptionId },
      data: { cancelAtPeriodEnd: false },
    });
    this.logger.log(`Subscription ${subscriptionId} reactivated`);
  }
}
