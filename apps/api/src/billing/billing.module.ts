import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { StripeWebhookService } from './stripe-webhook.service';
import { NowpaymentsService } from './nowpayments.service';
import { WalletService } from './wallet.service';
import { DunningService } from './dunning.service';

@Module({
  controllers: [BillingController],
  providers: [StripeWebhookService, NowpaymentsService, WalletService, DunningService],
  exports: [WalletService, DunningService],
})
export class BillingModule {}
