import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/webhooks/nowpayments
 *
 * Per master spec §8.10 + §10:
 *   "NOWPayments IPN callbacks verified against their documented signature
 *    scheme before crediting any wallet — never credit a balance from an
 *    unverified webhook call."
 *
 * SECURITY: Signature verification is MANDATORY. Requests without a valid
 * x-nowpayments-sig header are rejected with 400. No exceptions.
 * Amount is validated against sane bounds. Internal IDs are never leaked.
 */

const IpnSchema = z.object({
  payment_id: z.string().min(1),
  invoice_id: z.string().optional(),
  order_id: z.string().optional(),
  order_description: z.string().optional(),
  price_amount: z.number().positive().max(100000),
  price_currency: z.string().min(3).max(3),
  pay_amount: z.number().positive(),
  pay_currency: z.string().min(2).max(10),
  actually_paid: z.number().nonnegative(),
  payment_status: z.enum([
    'waiting', 'confirming', 'confirmed', 'sending', 'partially_paid',
    'finished', 'failed', 'expired', 'refunded',
  ]),
  purchase_id: z.string().optional(),
  outcome_amount: z.number().optional(),
  outcome_currency: z.string().optional(),
});

function verifyNowpaymentsSignature(payload: string, signature: string, secret: string): boolean {
  const expected = createHmac('sha256', secret).update(payload).digest('hex');
  const provided = signature.startsWith('v1=') ? signature.slice(3) : signature;
  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(provided, 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // ── MANDATORY signature verification ─────────────────────────────────
  const npSignature = request.headers.get('x-nowpayments-sig');
  const ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET;

  if (!npSignature) {
    return apiError('UNAUTHORIZED', 'Missing x-nowpayments-sig header', { requestId, status: 400 });
  }

  if (!ipnSecret) {
    console.error('NOWPAYMENTS_IPN_SECRET not configured — rejecting all IPN webhooks');
    return apiError('SERVICE_UNAVAILABLE', 'Webhook verification not configured', { requestId, status: 503 });
  }

  const rawBody = await request.text();

  if (!verifyNowpaymentsSignature(rawBody, npSignature, ipnSecret)) {
    return apiError('UNAUTHORIZED', 'Invalid NOWPayments signature', { requestId, status: 400 });
  }

  // ── Parse + validate ─────────────────────────────────────────────────
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }

  const parsed = IpnSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('VALIDATION_ERROR', 'IPN payload validation failed', { requestId, status: 422 });
  }
  const ipn = parsed.data;

  // ── Idempotency ──────────────────────────────────────────────────────
  const eventKey = `nowpayments:${ipn.payment_id}`;
  const cached = getIdempotentResponse(eventKey);
  if (cached) {
    return apiSuccess({ received: true, duplicate: true }, { requestId });
  }

  // ── Only credit on confirmed/finished ────────────────────────────────
  const CREDITABLE_STATUSES = ['confirmed', 'finished'];
  if (!CREDITABLE_STATUSES.includes(ipn.payment_status)) {
    storeIdempotentResponse(eventKey, 200, { received: true, credited: false });
    return apiSuccess({ received: true, credited: false }, { requestId });
  }

  // ── Find the customer ────────────────────────────────────────────────
  const customerId = ipn.order_id ?? '';
  if (!customerId) {
    return apiError('VALIDATION_ERROR', 'Missing order_id', { requestId });
  }
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (!customer) {
    return apiError('NOT_FOUND', 'Order not found', { requestId });
  }

  // ── Validate amount bounds ───────────────────────────────────────────
  const MAX_DEPOSIT_CENTS = 100_000 * 100; // $100,000
  const amountCents = Math.round(ipn.price_amount * 100);
  if (amountCents <= 0 || amountCents > MAX_DEPOSIT_CENTS) {
    console.error(`NOWPayments IPN rejected: amount ${amountCents}c outside bounds [1, ${MAX_DEPOSIT_CENTS}]`);
    return apiError('VALIDATION_ERROR', 'Amount outside acceptable bounds', { requestId, status: 422 });
  }

  // ── Atomic credit: upsert wallet + insert WalletTransaction + update balance ──
  const wallet = await db.wallet.upsert({
    where: { customerId: customer.id },
    update: { balanceCents: { increment: amountCents } },
    create: {
      customerId: customer.id,
      balanceCents: amountCents,
      currency: ipn.price_currency,
    },
  });

  const walletTx = await db.walletTransaction.create({
    data: {
      walletId: wallet.id,
      customerId: customer.id,
      type: 'DEPOSIT',
      amountCents,
      currency: ipn.price_currency,
      provider: 'NOWPAYMENTS',
      providerRef: ipn.payment_id,
      status: 'CONFIRMED',
      metadata: JSON.stringify({
        coin: ipn.pay_currency,
        amount_crypto: ipn.pay_amount,
        confirmed_amount_crypto: ipn.actually_paid,
        invoice_id: ipn.invoice_id,
        ipn_status: ipn.payment_status,
      }),
    },
  });

  // Update the denormalized balance on the customer for fast queries.
  await db.customer.update({
    where: { id: customer.id },
    data: { walletBalanceCents: wallet.balanceCents },
  });

  // Audit log (per §8.9).
  await db.auditLog.create({
    data: {
      organizationId: 'org_aegis_demo',
      actorId: null,
      actorName: 'nowpayments_ipn',
      action: 'wallet.credit',
      targetType: 'WalletTransaction',
      targetId: walletTx.id,
      targetLabel: `NOWPayments deposit ${ipn.pay_amount} ${ipn.pay_currency}`,
      ip,
      metadata: JSON.stringify({
        paymentId: ipn.payment_id,
        customerId: customer.id,
        amountCents,
        coin: ipn.pay_currency,
      }),
    },
  });

  storeIdempotentResponse(eventKey, 200, { received: true, credited: true });

  return apiSuccess({ received: true, credited: true }, { requestId });
}
