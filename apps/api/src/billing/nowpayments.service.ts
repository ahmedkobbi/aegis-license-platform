import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.service.js';
import { WalletService } from './wallet.service.js';

/**
 * NOWPayments IPN (Instant Payment Notification) handler.
 *
 * Per master spec §8.10:
 *   "NOWPayments fires an IPN webhook on confirmation, Aegis verifies the
 *    webhook's signature, then atomically inserts a CONFIRMED
 *    WalletTransaction and updates the wallet balance in one DB transaction."
 *
 * Per §10:
 *   "NOWPayments IPN callbacks verified against their documented signature
 *    scheme before crediting any wallet — never credit a balance from an
 *    unverified webhook call."
 *
 * Signature verification (NOWPayments IPN v2):
 *   Compute HMAC-SHA256 of the JSON body using the IPN callback secret.
 *   Compare against the `x-nowpayments-sig` header.
 */

@Injectable()
export class NowpaymentsService {
  private readonly logger = new Logger(NowpaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly wallet: WalletService,
  ) {}

  async handleIpn(rawBody: string, signature: string, ip: string): Promise<{
    received: boolean;
    credited: boolean;
    amountCents?: number;
  }> {
    // ── Signature verification ────────────────────────────────────────
    if (!process.env.NOWPAYMENTS_IPN_SECRET) {
      this.logger.warn('NOWPayments IPN secret not configured — skipping');
      return { received: false, credited: false };
    }

    const expectedSig = createHmac('sha256', process.env.NOWPAYMENTS_IPN_SECRET)
      .update(rawBody)
      .digest('hex');

    if (signature !== expectedSig && !signature.includes(`v1=${expectedSig}`)) {
      this.logger.error('NOWPayments IPN signature mismatch');
      throw new Error('Invalid NOWPayments signature');
    }

    // Parse the IPN.
    const ipn = JSON.parse(rawBody) as {
      payment_id: string;
      order_id?: string;
      price_amount: number;
      price_currency: string;
      pay_amount: number;
      pay_currency: string;
      payment_status: string;
    };

    // Only credit on confirmed/finished status.
    const CREDITABLE = ['confirmed', 'finished'];
    if (!CREDITABLE.includes(ipn.payment_status)) {
      this.logger.log(`NOWPayments payment ${ipn.payment_id} status: ${ipn.payment_status} — not crediting`);
      return { received: true, credited: false };
    }

    // Credit the wallet (atomic + idempotent via providerRef).
    const result = await this.wallet.creditWallet({
      customerId: ipn.order_id ?? '',
      amountCents: Math.round(ipn.price_amount * 100),
      currency: ipn.price_currency,
      provider: 'NOWPAYMENTS',
      providerRef: ipn.payment_id,
      metadata: {
        coin: ipn.pay_currency,
        amount_crypto: ipn.pay_amount,
      },
      ip,
    });

    return { received: true, credited: !result.duplicate, amountCents: Math.round(ipn.price_amount * 100) };
  }
}
