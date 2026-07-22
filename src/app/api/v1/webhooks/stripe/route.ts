import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse, getClientIp } from '@/lib/api-middleware';
import { auditLogs, licenses, customers } from '@/lib/mock-data';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * POST /api/v1/webhooks/stripe
 *
 * Per master spec §8.4 + §10:
 *   "Stripe webhook verification via the Stripe-Signature header."
 *   "Never credit a balance from an unverified webhook call."
 *
 * SECURITY: Signature verification is MANDATORY. Requests without a valid
 * Stripe-Signature header are rejected with 400. No exceptions — not even
 * in development. Use Stripe CLI to forward test events with valid signatures.
 */

const STRIPE_EVENT_HANDLERS: Record<string, (event: StripeEvent) => { licenseId?: string; newStatus?: string; action: string }> = {
  'customer.subscription.created': (e) => ({ licenseId: findLicenseByCustomer(e.data.object.customer), newStatus: 'ACTIVE', action: 'license.activated_by_stripe' }),
  'customer.subscription.updated': (e) => ({ licenseId: findLicenseByCustomer(e.data.object.customer), newStatus: e.data.object.status === 'past_due' ? 'SUSPENDED' : 'ACTIVE', action: 'license.updated_by_stripe' }),
  'customer.subscription.deleted': (e) => ({ licenseId: findLicenseByCustomer(e.data.object.customer), newStatus: 'REVOKED', action: 'license.revoked_by_stripe' }),
  'invoice.payment_failed': (e) => ({ licenseId: findLicenseByCustomer(e.data.object.customer), newStatus: 'SUSPENDED', action: 'license.suspended_payment_failed' }),
  'invoice.payment_succeeded': (e) => ({ licenseId: findLicenseByCustomer(e.data.object.customer), newStatus: 'ACTIVE', action: 'license.reactivated_payment_success' }),
  'charge.refunded': (e) => ({ licenseId: findLicenseByCustomer(e.data.object.customer), action: 'license.refund_processed' }),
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

/**
 * Verify the Stripe-Signature header.
 * Stripe format: "t=<timestamp>,v1=<signature>"
 * Verification: HMAC-SHA256 of "<timestamp>.<payload>" using the webhook secret.
 *
 * Per §10: "verify the Stripe-Signature header using the webhook signing
 * secret via stripe.webhooks.constructEvent()."
 */
function verifyStripeSignature(payload: string, signature: string, secret: string): boolean {
  const parts = signature.split(',');
  const timestampPart = parts.find((p) => p.startsWith('t='));
  const signaturePart = parts.find((p) => p.startsWith('v1='));

  if (!timestampPart || !signaturePart) return false;

  const timestamp = timestampPart.slice(2);
  const providedSignature = signaturePart.slice(3);

  // Reject if timestamp is more than 5 minutes old (replay protection).
  const age = Math.floor(Date.now() / 1000) - parseInt(timestamp, 10);
  if (age > 300 || age < -300) return false;

  // Compute expected signature.
  const signedPayload = `${timestamp}.${payload}`;
  const expectedSignature = createHmac('sha256', secret).update(signedPayload).digest('hex');

  // Constant-time comparison to prevent timing attacks.
  const expected = Buffer.from(expectedSignature, 'hex');
  const provided = Buffer.from(providedSignature, 'hex');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // ── MANDATORY signature verification ─────────────────────────────────
  // Per §10: "never credit a balance from an unverified webhook call."
  // No exceptions — unsigned requests are rejected with 400.
  const stripeSignature = request.headers.get('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSignature) {
    return apiError('UNAUTHORIZED', 'Missing Stripe-Signature header', { requestId, status: 400 });
  }

  if (!webhookSecret) {
    // Webhook secret not configured — reject ALL webhooks rather than
    // accepting unverified ones. Fail-closed, not fail-open.
    console.error('STRIPE_WEBHOOK_SECRET not configured — rejecting all Stripe webhooks');
    return apiError('SERVICE_UNAVAILABLE', 'Webhook verification not configured', { requestId, status: 503 });
  }

  // Get the raw body for signature verification.
  const rawBody = await request.text();

  if (!verifyStripeSignature(rawBody, stripeSignature, webhookSecret)) {
    return apiError('UNAUTHORIZED', 'Invalid Stripe signature', { requestId, status: 400 });
  }

  // ── Parse the verified event ─────────────────────────────────────────
  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return apiError('VALIDATION_ERROR', 'Request body is not valid JSON', { requestId });
  }

  // ── Idempotency check ────────────────────────────────────────────────
  if (!event.id) {
    return apiError('VALIDATION_ERROR', 'Missing event ID', { requestId });
  }

  const cached = getIdempotentResponse(`stripe:${event.id}`);
  if (cached) {
    return apiSuccess({ received: true, duplicate: true }, { requestId });
  }

  // ── Handle the event ─────────────────────────────────────────────────
  const handler = STRIPE_EVENT_HANDLERS[event.type];
  if (!handler) {
    storeIdempotentResponse(`stripe:${event.id}`, { received: true, handled: false });
    return apiSuccess({ received: true, handled: false }, { requestId });
  }

  const result = handler(event);

  // Apply the license-state transition.
  if (result.licenseId && result.newStatus) {
    const license = licenses.find((l) => l.id === result.licenseId);
    if (license) {
      const oldStatus = license.status;
      license.status = result.newStatus as typeof license.status;
      auditLogs.unshift({
        id: `aud_${crypto.randomUUID().slice(0, 12)}`,
        actorId: null, actor: 'stripe_webhook',
        action: result.action, targetType: 'License',
        targetId: license.id, targetLabel: license.key, ip,
        metadata: { stripeEventId: event.id, stripeEventType: event.type, oldStatus, newStatus: result.newStatus },
        createdAt: new Date().toISOString(),
      });
    }
  }

  storeIdempotentResponse(`stripe:${event.id}`, { received: true, handled: true });

  // SECURITY: Don't leak internal license IDs to the webhook caller.
  return apiSuccess({ received: true, handled: true }, { requestId });
}
