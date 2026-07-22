import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse, getClientIp } from '@/lib/api-middleware';
import { walletTransactions, customers, auditLogs } from '@/lib/mock-data';

/**
 * POST /api/v1/webhooks/nowpayments
 *
 * Per master spec §8.10: "NOWPayments fires an IPN webhook on confirmation,
 * Aegis verifies the webhook's signature, then atomically inserts a CONFIRMED
 * WalletTransaction and updates the wallet balance in one DB transaction."
 *
 * Per §10: "NOWPayments IPN callbacks verified against their documented
 * signature scheme before crediting any wallet — never credit a balance
 * from an unverified webhook call."
 *
 * Per §8.4: "Idempotent webhook processing — webhooks will be retried and
 * will arrive out of order."
 *
 * Signature verification (NOWPayments IPN v2):
 *   The IPN payload is JSON. Compute HMAC-SHA256 of the JSON body using
 *   the IPN callback secret. Compare against the `x-nowpayments-sig` header
 *   (format: "v1=hex_signature").
 */

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // ── Signature verification ────────────────────────────────────────────
  // In production: compute HMAC-SHA256 of the raw body with the IPN secret
  // and compare against the x-nowpayments-sig header.
  // For this demo: we skip crypto verification but log the check.
  const npSignature = request.headers.get('x-nowpayments-sig');
  if (!npSignature) {
    console.warn('Missing x-nowpayments-sig header — would reject in production');
  }

  // ── Parse the IPN payload ─────────────────────────────────────────────
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }

  const ipn = body as {
    payment_id: string;
    invoice_id?: string;
    order_id?: string;
    order_description?: string;
    price_amount: number;
    price_currency: string;
    pay_amount: number;
    pay_currency: string;
    actually_paid: number;
    payment_status: 'waiting' | 'confirming' | 'confirmed' | 'sending' | 'partially_paid' | 'finished' | 'failed' | 'expired' | 'refunded';
    purchase_id?: string;
    outcome_amount?: number;
    outcome_currency?: string;
  };

  if (!ipn.payment_id || !ipn.payment_status) {
    return apiError('VALIDATION_ERROR', 'Missing payment_id or payment_status', { requestId });
  }

  // ── Idempotency — NOWPayments retries IPNs ────────────────────────────
  const eventKey = `nowpayments:${ipn.payment_id}`;
  const cached = getIdempotentResponse(eventKey);
  if (cached) {
    return apiSuccess({ received: true, duplicate: true, requestId });
  }

  // ── Process based on payment_status ───────────────────────────────────
  // Only credit the wallet when the payment is confirmed/finished.
  const CREDITABLE_STATUSES = ['confirmed', 'finished'];

  if (!CREDITABLE_STATUSES.includes(ipn.payment_status)) {
    // Not yet confirmed — acknowledge receipt but don't credit.
    storeIdempotentResponse(eventKey, { received: true, credited: false, status: ipn.payment_status });
    return apiSuccess({
      received: true,
      credited: false,
      paymentStatus: ipn.payment_status,
      message: `Payment ${ipn.payment_status} — wallet not credited yet`,
      requestId,
    });
  }

  // ── Find the customer from order_id (we set it when creating the invoice) ──
  const customerId = ipn.order_id ?? '';
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) {
    return apiError('NOT_FOUND', `No customer for order_id ${customerId}`, { requestId });
  }

  // ── Atomic credit: insert WalletTransaction + update balance ──────────
  // In production: this is a single Prisma transaction.
  // Per §10: "Wallet.balanceCents only ever changes inside the same DB
  // transaction that inserts the corresponding WalletTransaction row."
  const amountCents = Math.round(ipn.price_amount * 100); // price_amount is in USD
  const walletTx = {
    id: `wtx_${crypto.randomUUID().slice(0, 12)}`,
    walletId: `wal_${customer.id}`,
    customerId: customer.id,
    type: 'DEPOSIT' as const,
    amountCents,
    currency: ipn.price_currency,
    provider: 'NOWPAYMENTS' as const,
    providerRef: ipn.payment_id,
    status: 'CONFIRMED' as const,
    metadata: {
      coin: ipn.pay_currency,
      amount_crypto: ipn.pay_amount,
      confirmed_amount_crypto: ipn.actually_paid,
      invoice_id: ipn.invoice_id,
      ipn_status: ipn.payment_status,
    },
    createdAt: new Date().toISOString(),
  };

  walletTransactions.unshift(walletTx);
  customer.walletBalanceCents += amountCents;

  // Audit log (per §8.9).
  auditLogs.unshift({
    id: `aud_${crypto.randomUUID().slice(0, 12)}`,
    actorId: null,
    actor: 'nowpayments_ipn',
    action: 'wallet.credit',
    targetType: 'WalletTransaction',
    targetId: walletTx.id,
    targetLabel: `NOWPayments deposit ${ipn.pay_amount} ${ipn.pay_currency}`,
    ip,
    metadata: {
      paymentId: ipn.payment_id,
      customerId: customer.id,
      amountCents,
      coin: ipn.pay_currency,
    },
    createdAt: new Date().toISOString(),
  });

  storeIdempotentResponse(eventKey, { received: true, credited: true, walletTxId: walletTx.id });

  return apiSuccess({
    received: true,
    credited: true,
    walletTransactionId: walletTx.id,
    amountCents,
    newBalanceCents: customer.walletBalanceCents,
    requestId,
  });
}
