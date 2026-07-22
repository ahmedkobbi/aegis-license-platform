import { Controller, Post, Headers, Ip, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StripeWebhookService } from './stripe-webhook.service.js';
import { NowpaymentsService } from './nowpayments.service.js';

/**
 * Billing controller — inbound webhook receivers.
 *
 * Per §8.4: "Idempotent webhook processing — webhooks will be retried and
 * will arrive out of order."
 */

@ApiTags('Webhooks')
@Controller('v1/webhooks')
export class BillingController {
  constructor(
    private readonly stripe: StripeWebhookService,
    private readonly nowpayments: NowpaymentsService,
  ) {}

  @Post('stripe')
  @ApiOperation({ summary: 'Stripe webhook receiver' })
  @ApiResponse({ status: 200, description: 'Event received' })
  async stripeWebhook(
    @Req() req: FastifyRequest,
    @Headers('stripe-signature') signature: string,
    @Ip() ip: string,
  ) {
    if (!signature) {
      throw new BadRequestException('Missing Stripe-Signature header');
    }
    // We need the raw body for signature verification.
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    return this.stripe.handleWebhook(rawBody, signature, ip);
  }

  @Post('nowpayments')
  @ApiOperation({ summary: 'NOWPayments IPN receiver' })
  @ApiResponse({ status: 200, description: 'IPN received' })
  async nowpaymentsWebhook(
    @Req() req: FastifyRequest,
    @Headers('x-nowpayments-sig') signature: string,
    @Ip() ip: string,
  ) {
    if (!signature) {
      throw new BadRequestException('Missing x-nowpayments-sig header');
    }
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    return this.nowpayments.handleIpn(rawBody, signature, ip);
  }
}
