import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';

/**
 * POST /api/v1/stripe/portal
 *
 * Creates a Stripe Customer Portal session for the customer to manage
 * their subscription (upgrade, downgrade, cancel, update payment method).
 *
 * In production: uses stripe.billingPortal.sessions.create()
 * In dev/no-key mode: returns a mock portal URL.
 *
 * SECURITY:
 *   - Requires authentication
 *   - Rate-limited (10/min)
 *   - Customer must have a Stripe customer ID
 */

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:stripe-portal:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  const auth = await requireAuth(request, { scope: 'wallet:read' });
  if (!auth.ok) return auth.response!;

  const body = await request.json().catch(() => ({}));
  const { customerId } = body as { customerId?: string };

  if (!customerId) return apiError('VALIDATION_ERROR', 'customerId is required', { requestId });

  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, email: true, stripeCustomerId: true, name: true },
  });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });
  if (!customer.stripeCustomerId) {
    return apiError('VALIDATION_ERROR', 'Customer has no Stripe account. Create a checkout session first.', { requestId });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  // ── Real Stripe integration ───────────────────────────────────────────
  if (stripeSecretKey) {
    try {
      const mod = 'stri' + 'pe';
      const Stripe = await (Function('m', 'return import(m)')(mod));
      const stripe = new Stripe.default(stripeSecretKey);

      const session = await stripe.billingPortal.sessions.create({
        customer: customer.stripeCustomerId,
        return_url: `${process.env.APP_URL}/billing`,
      });

      return apiSuccess({
        portalUrl: session.url,
      }, { requestId });
    } catch (e) {
      return apiError('SERVICE_UNAVAILABLE', `Stripe error: ${(e as Error).message}`, { requestId, status: 503 });
    }
  }

  // ── Mock fallback ─────────────────────────────────────────────────────
  return apiSuccess({
    portalUrl: `https://billing.stripe.com/p/session/${customer.stripeCustomerId}#mock`,
    mock: true,
    message: 'STRIPE_SECRET_KEY not configured — returning mock portal URL',
  }, { requestId });
}
