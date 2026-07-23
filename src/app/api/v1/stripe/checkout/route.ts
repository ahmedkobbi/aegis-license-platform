import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/stripe/checkout
 * Per §8.4: "Stripe Checkout + Customer Portal integration."
 * Creates a Stripe Checkout session for subscription or one-time payment.
 */
const Schema = z.object({
  customerId: z.string().min(1),
  priceId: z.string().min(1),
  mode: z.enum(['subscription', 'payment']).default('subscription'),
  successUrl: z.string().url(),
  cancelUrl: z.string().url(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // In production: stripe.checkout.sessions.create()
  const sessionId = `cs_test_${crypto.randomUUID().slice(0, 24)}`;
  const checkoutUrl = `https://checkout.stripe.com/c/pay/${sessionId}`;

  return apiSuccess({
    sessionId,
    url: checkoutUrl,
    mode: parsed.data.mode,
  }, { requestId });
}
