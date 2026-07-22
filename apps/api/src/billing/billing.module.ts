import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller.js';
import { StripeWebhookService } from './stripe-webhook.service.js';
import { NowpaymentsService } from './nowpayments.service.js';
import { WalletService } from './wallet.service.js';
import { DunningService } from './dunning.service.js';

@Module({
  controllers: [BillingController],
  providers: [StripeWebhookService, NowpaymentsService, WalletService, DunningService],
  exports: [WalletService, DunningService],
})
export class BillingModule {}
