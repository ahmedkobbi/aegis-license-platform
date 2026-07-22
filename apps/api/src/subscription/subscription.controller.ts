import { Controller, Post, Body, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SubscriptionService } from './subscription.service.js';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller('v1/subscriptions')
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get()
  @ApiOperation({ summary: 'List subscriptions for a customer' })
  async list(@Query('customerId') customerId: string) {
    return { subscriptions: await this.subscriptions.getCustomerSubscriptions(customerId) };
  }

  @Post('checkout')
  @ApiOperation({ summary: 'Create a Stripe Checkout session' })
  async createCheckout(@Body() body: {
    customerId: string;
    priceId: string;
    mode: 'subscription' | 'payment';
    successUrl: string;
    cancelUrl: string;
  }) {
    return this.subscriptions.createCheckoutSession(body);
  }

  @Post('portal')
  @ApiOperation({ summary: 'Create a Stripe Customer Portal session' })
  async createPortal(@Body() body: { customerId: string }) {
    return this.subscriptions.createCustomerPortalSession(body.customerId);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel subscription at period end' })
  async cancel(@Param('id') id: string) {
    await this.subscriptions.cancelAtPeriodEnd(id);
    return { cancelled: true };
  }

  @Post(':id/reactivate')
  @ApiOperation({ summary: 'Reactivate a cancelled subscription' })
  async reactivate(@Param('id') id: string) {
    await this.subscriptions.reactivate(id);
    return { reactivated: true };
  }
}
