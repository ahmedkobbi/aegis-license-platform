import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse, getClientIp } from '@/lib/api-middleware';
import { auditLogs, licenses, customers } from '@/lib/mock-data';

/**
 * POST /api/v1/webhooks/stripe
 *
 * Per master spec §8.4: "Stripe Checkout + Customer Portal integration;
 * webhook handlers for customer.subscription.created/updated/deleted,
 * invoice.payment_failed, etc., each mapped to a license-state transition."
 *
 * Per §8.4: "Idempotent webhook processing (store and check Stripe/NOWPayments
 * event IDs) — webhooks *will* be retried and *will* arrive out of order."
 *
 * Per §10: "NOWPayments IPN callbacks verified against their documented
 * signature scheme before crediting any wallet" — same principle for Stripe:
 * verify the Stripe-Signature header before processing.
 */

// Stripe event IDs we handle + their license-state transitions.
const STRIPE_EVENT_HANDLERS: Record<string, (event: StripeEvent) => { licenseId?: string; newStatus?: string; action: string }> = {
  'customer.subscription.created': (e) => ({
    licenseId: findLicenseByCustomer(e.data.object.customer),
    newStatus: 'ACTIVE',
    action: 'license.activated_by_stripe',
  }),
  'customer.subscription.updated': (e) => ({
    licenseId: findLicenseByCustomer(e.data.object.customer),
    newStatus: e.data.object.status === 'past_due' ? 'SUSPENDED' : 'ACTIVE',
    action: 'license.updated_by_stripe',
  }),
  'customer.subscription.deleted': (e) => ({
    licenseId: findLicenseByCustomer(e.data.object.customer),
    newStatus: 'REVOKED',
    action: 'license.revoked_by_stripe',
  }),
  'invoice.payment_failed': (e) => ({
    licenseId: findLicenseByCustomer(e.data.object.customer),
    newStatus: 'SUSPENDED',
    action: 'license.suspended_payment_failed',
  }),
  'invoice.payment_succeeded': (e) => ({
    licenseId: findLicenseByCustomer(e.data.object.customer),
    newStatus: 'ACTIVE',
    action: 'license.reactivated_payment_success',
  }),
  'charge.refunded': (e) => ({
    licenseId: findLicenseByCustomer(e.data.object.customer),
    action: 'license.refund_processed',
  }),
};

interface StripeEvent {
  id: string;
  type: string;
  data: { object: { customer?: string; status?: string } };
  created: number;
}

function findLicenseByCustomer(stripeCustomerId?: string): string | undefined {
  if (!stripeCustomerId) return undefined;
  const customer = customers.find((c) => c.stripeCustomerId === stripeCustomerId);
  if (!customer) return undefined;
  return licenses.find((l) => l.customerId === customer.id)?.id;
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // ── Signature verification ────────────────────────────────────────────
  // In production: verify the Stripe-Signature header using the webhook
  // signing secret via stripe.webhooks.constructEvent().
  // For this demo: we skip verification but log a warning.
  const stripeSignature = request.headers.get('stripe-signature');
  if (!stripeSignature) {
    // In production, return 400. Demo: log + continue.
    console.warn('Missing Stripe-Signature header — would reject in production');
  }

  // ── Parse the event ───────────────────────────────────────────────────
  let event: StripeEvent;
  try {
    event = (await request.json()) as StripeEvent;
  } catch {
    return apiError('VALIDATION_ERROR', 'Request body is not valid JSON', { requestId });
  }

  // ── Idempotency check — Stripe retries webhooks ───────────────────────
  const eventId = event.id;
  if (!eventId) {
    return apiError('VALIDATION_ERROR', 'Missing event ID', { requestId });
  }

  const cached = getIdempotentResponse(`stripe:${eventId}`);
  if (cached) {
    // Return 200 immediately — Stripe considers this a successful delivery.
    return apiSuccess({ received: true, duplicate: true, requestId });
  }

  // ── Handle the event ──────────────────────────────────────────────────
  const handler = STRIPE_EVENT_HANDLERS[event.type];
  if (!handler) {
    // Unhandled event type — acknowledge receipt but don't process.
    storeIdempotentResponse(`stripe:${eventId}`, { received: true, handled: false, type: event.type });
    return apiSuccess({ received: true, handled: false, type: event.type, requestId });
  }

  const result = handler(event);

  // Apply the license-state transition (in production: Prisma transaction).
  if (result.licenseId && result.newStatus) {
    const license = licenses.find((l) => l.id === result.licenseId);
    if (license) {
      const oldStatus = license.status;
      license.status = result.newStatus as typeof license.status;
      // Audit log every transition (per §8.2).
      auditLogs.unshift({
        id: `aud_${crypto.randomUUID().slice(0, 12)}`,
        actorId: null,
        actor: 'stripe_webhook',
        action: result.action,
        targetType: 'License',
        targetId: license.id,
        targetLabel: license.key,
        ip,
        metadata: {
          stripeEventId: eventId,
          stripeEventType: event.type,
          oldStatus,
          newStatus: result.newStatus,
        },
        createdAt: new Date().toISOString(),
      });
    }
  }

  storeIdempotentResponse(`stripe:${eventId}`, { received: true, handled: true, type: event.type, licenseId: result.licenseId });

  return apiSuccess({
    received: true,
    handled: true,
    type: event.type,
    licenseId: result.licenseId,
    newStatus: result.newStatus,
    requestId,
  });
}
