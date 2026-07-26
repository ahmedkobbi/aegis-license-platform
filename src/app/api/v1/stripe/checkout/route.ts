import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { validatePayment, processSecurePayment, generateIdempotencyKey, checkIdempotency, detectDuplicatePayment, checkPaymentVelocity } from '@/lib/payment-security';
import { stripeCircuitBreaker } from '@/lib/crash-protection';
import { z } from 'zod';

/**
 * POST /api/v1/stripe/checkout
 *
 * Secure payment processing with:
 *   - Idempotency enforcement (never charge twice)
 *   - Amount + currency validation
 *   - Duplicate payment detection (5-min window)
 *   - Velocity checks (max 10 payments/hour/customer)
 *   - 3DS/SCA routing (Stripe automatic)
 *   - Circuit breaker (stops if Stripe is down)
 *   - Full audit trail
 *
 * SECURITY: No card data ever touches our server — Stripe handles
 * all card collection via Stripe Elements / Checkout.
 */

const Schema = z.object({
  customerId: z.string().min(1),
  amountCents: z.number().int().positive(),
  currency: z.string().length(3).default('USD'),
  productId: z.string().optional(),
  policyId: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:stripe-checkout:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many payment requests', { requestId, status: 429 });

  const auth = await requireAuth(request, { scope: 'wallet:write' });
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Verify customer exists
  const customer = await db.customer.findUnique({
    where: { id: parsed.data.customerId },
    select: { id: true, email: true, stripeCustomerId: true, name: true },
  });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });

  // ── Payment security checks ───────────────────────────────────────────

  // 1. Validate payment
  const validation = validatePayment({
    id: `intent_${crypto.randomUUID().slice(0, 12)}`,
    customerId: parsed.data.customerId,
    amountCents: parsed.data.amountCents,
    currency: parsed.data.currency,
    productId: parsed.data.productId,
    policyId: parsed.data.policyId,
  });
  if (!validation.valid) {
    return apiError('VALIDATION_ERROR', `Payment validation failed: ${validation.errors.join('; ')}`, { requestId, details: { errors: validation.errors } });
  }

  // 2. Idempotency check
  const idempotencyKey = generateIdempotencyKey({
    id: '',
    customerId: parsed.data.customerId,
    amountCents: parsed.data.amountCents,
    currency: parsed.data.currency,
    productId: parsed.data.productId,
    policyId: parsed.data.policyId,
  });
  const cachedResult = checkIdempotency(idempotencyKey);
  if (cachedResult) {
    return apiSuccess({
      ...cachedResult,
      cached: true,
      message: 'Payment already processed — returning cached result',
    }, { requestId });
  }

  // 3. Duplicate detection
  const duplicate = await detectDuplicatePayment(parsed.data.customerId, parsed.data.amountCents, 'STRIPE');
  if (duplicate.isDuplicate) {
    return apiError('CONFLICT', 'Duplicate payment detected — a similar payment was made recently', { requestId, details: { existingTransactionId: duplicate.existingTransactionId } });
  }

  // 4. Velocity check
  const velocity = await checkPaymentVelocity(parsed.data.customerId);
  if (!velocity.allowed) {
    return apiError('RATE_LIMITED', `Payment velocity limit exceeded (${velocity.count}/${velocity.limit} per hour)`, { requestId, status: 429 });
  }

  // 5. Process payment via circuit breaker
  const result: any = await stripeCircuitBreaker.execute(async () => {
    return processSecurePayment({
      id: `intent_${crypto.randomUUID().slice(0, 12)}`,
      customerId: parsed.data.customerId,
      amountCents: parsed.data.amountCents,
      currency: parsed.data.currency,
      productId: parsed.data.productId,
      policyId: parsed.data.policyId,
      metadata: parsed.data.metadata,
    });
  }).catch((e) => ({
    success: false,
    status: 'failed' as const,
    error: `Payment processing unavailable: ${(e as Error).message}`,
    idempotencyKey,
  }));

  if (!result.success) {
    return apiError('PAYMENT_FAILED', result.error ?? 'Payment processing failed', { requestId, details: { idempotencyKey } });
  }

  return apiSuccess({
    paymentId: result.paymentId,
    status: result.status,
    clientSecret: result.clientSecret,
    nextAction: result.nextAction,
    redirectUrl: result.redirectUrl,
    idempotencyKey: result.idempotencyKey,
    message: result.nextAction === '3ds_redirect'
      ? '3DS authentication required — redirect the customer to complete payment'
      : 'Payment processed successfully',
  }, { requestId });
}
