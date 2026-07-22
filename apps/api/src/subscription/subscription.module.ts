import { Module } from '@nestjs/common';
import { SubscriptionController } from './subscription.controller.js';
import { SubscriptionService } from './subscription.service.js';

/**
 * Subscription module — manages Stripe subscriptions.
 *
 * Per master spec §8.4: "Stripe Checkout + Customer Portal integration."
 * Per §7: Subscription model with stripeSubId, status, currentPeriodEnd.
 *
 * Separate from the billing webhook handler — this module manages the
 * CRUD + state machine for subscriptions, while the webhook handler
 * receives Stripe events and calls this service to update state.
 */

@Module({
  controllers: [SubscriptionController],
  providers: [SubscriptionService],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
