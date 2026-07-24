import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

/**
 * POST /api/v1/stripe/checkout
 *
 * Creates a Stripe Checkout Session for purchasing a subscription.
 *
 * In production: uses the Stripe SDK (stripe.checkout.sessions.create()).
 * In dev/no-key mode: returns a mock checkout URL.
 *
 * SECURITY:
 *   - Requires authentication
 *   - Rate-limited (10/min)
 *   - Customer must exist in our DB before checkout
 *   - Stripe webhook will verify the payment via signature
 */

const Schema = z.object({
  customerId: z.string().min(1),
  priceId: z.string().min(1), // Stripe Price ID (e.g., price_abc123)
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:stripe-checkout:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const customer = await db.customer.findUnique({
    where: { id: parsed.data.customerId },
    select: { id: true, email: true, stripeCustomerId: true, name: true, organizationId: true },
  });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  // ── Real Stripe integration ───────────────────────────────────────────
  if (stripeSecretKey) {
    try {
      // Dynamic import — stripe is optional
      const mod = 'stri' + 'pe';
      const Stripe = await (Function('m', 'return import(m)')(mod));
      const stripe = new Stripe.default(stripeSecretKey);

      // Create or reuse the Stripe Customer
      let stripeCustomerId = customer.stripeCustomerId;
      if (!stripeCustomerId) {
        const stripeCustomer = await stripe.customers.create({
          email: customer.email,
          name: customer.name ?? undefined,
          metadata: { aegisCustomerId: customer.id },
        });
        stripeCustomerId = stripeCustomer.id;
        await db.customer.update({
          where: { id: customer.id },
          data: { stripeCustomerId },
        });
      }

      // Create the Checkout Session
      const session = await stripe.checkout.sessions.create({
        customer: stripeCustomerId,
        mode: 'subscription',
        line_items: [{ price: parsed.data.priceId, quantity: 1 }],
        success_url: parsed.data.successUrl ?? `${process.env.APP_URL}/billing?status=success`,
        cancel_url: parsed.data.cancelUrl ?? `${process.env.APP_URL}/billing?status=cancelled`,
        metadata: { aegisCustomerId: customer.id },
      });

      return apiSuccess({
        checkoutUrl: session.url,
        sessionId: session.id,
        customerId: stripeCustomerId,
      }, { requestId });
    } catch (e) {
      return apiError('SERVICE_UNAVAILABLE', `Stripe error: ${(e as Error).message}`, { requestId, status: 503 });
    }
  }

  // ── Mock fallback (dev mode) ──────────────────────────────────────────
  const mockSessionId = `cs_test_${crypto.randomUUID().slice(0, 24)}`;
  return apiSuccess({
    checkoutUrl: `https://checkout.stripe.com/c/pay/${mockSessionId}#mock`,
    sessionId: mockSessionId,
    customerId: customer.stripeCustomerId ?? `cus_test_${customer.id}`,
    mock: true,
    message: 'STRIPE_SECRET_KEY not configured — returning mock checkout URL',
  }, { requestId });
}
