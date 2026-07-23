import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/stripe/portal
 * Per master spec §8.6:
 *   "Manage subscription and payment method (Stripe Customer Portal)."
 *
 * Creates a Stripe Customer Portal session and returns the URL.
 * The customer portal lets the customer:
 *   - Update their payment method
 *   - Cancel/change their subscription
 *   - View billing history + download invoices
 */
export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const { customerId } = body as { customerId?: string };

  if (!customerId) return apiError('VALIDATION_ERROR', 'customerId is required', { requestId });

  // In production: stripe.billingPortal.sessions.create({ customer: stripeCustomerId, return_url })
  const portalUrl = `https://billing.stripe.com/p/session/${customerId}`;

  return apiSuccess({ url: portalUrl }, { requestId });
}
