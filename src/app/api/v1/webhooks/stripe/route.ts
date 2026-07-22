import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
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

interface StripeEvent {
  id: string;
  type: string;
  data: { object: { customer?: string; status?: string } };
  created: number;
}

async function findLicenseByStripeCustomer(stripeCustomerId?: string): Promise<{ id: string; key: string; status: string } | null> {
  if (!stripeCustomerId) return null;
  const customer = await db.customer.findUnique({
    where: { stripeCustomerId },
    select: { id: true },
  });
  if (!customer) return null;
  const license = await db.license.findFirst({
    where: { customerId: customer.id },
    select: { id: true, key: true, status: true },
  });
  return license ?? null;
}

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

  const signedPayload = `${timestamp}.${payload}`;
  const expectedSignature = createHmac('sha256', secret).update(signedPayload).digest('hex');

  const expected = Buffer.from(expectedSignature, 'hex');
  const provided = Buffer.from(providedSignature, 'hex');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // ── MANDATORY signature verification ─────────────────────────────────
  const stripeSignature = request.headers.get('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSignature) {
    return apiError('UNAUTHORIZED', 'Missing Stripe-Signature header', { requestId, status: 400 });
  }

  if (!webhookSecret) {
    // Fail-closed, not fail-open.
    console.error('STRIPE_WEBHOOK_SECRET not configured — rejecting all Stripe webhooks');
    return apiError('SERVICE_UNAVAILABLE', 'Webhook verification not configured', { requestId, status: 503 });
  }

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

  // ── Determine the license-state transition ───────────────────────────
  let newStatus: string | undefined;
  let action: string;
  switch (event.type) {
    case 'customer.subscription.created':
      newStatus = 'ACTIVE';
      action = 'license.activated_by_stripe';
      break;
    case 'customer.subscription.updated':
      newStatus = event.data.object.status === 'past_due' ? 'SUSPENDED' : 'ACTIVE';
      action = 'license.updated_by_stripe';
      break;
    case 'customer.subscription.deleted':
      newStatus = 'REVOKED';
      action = 'license.revoked_by_stripe';
      break;
    case 'invoice.payment_failed':
      newStatus = 'SUSPENDED';
      action = 'license.suspended_payment_failed';
      break;
    case 'invoice.payment_succeeded':
      newStatus = 'ACTIVE';
      action = 'license.reactivated_payment_success';
      break;
    case 'charge.refunded':
      action = 'license.refund_processed';
      break;
    default:
      storeIdempotentResponse(`stripe:${event.id}`, 200, { received: true, handled: false });
      return apiSuccess({ received: true, handled: false }, { requestId });
  }

  const license = await findLicenseByStripeCustomer(event.data.object.customer);

  if (license && newStatus) {
    const oldStatus = license.status;
    await db.license.update({
      where: { id: license.id },
      data: { status: newStatus },
    });

    await db.auditLog.create({
      data: {
        organizationId: 'org_aegis_demo',
        actorId: null,
        actorName: 'stripe_webhook',
        action,
        targetType: 'License',
        targetId: license.id,
        targetLabel: license.key,
        ip,
        metadata: JSON.stringify({
          stripeEventId: event.id,
          stripeEventType: event.type,
          oldStatus,
          newStatus,
        }),
      },
    });
  }

  storeIdempotentResponse(`stripe:${event.id}`, 200, { received: true, handled: true });

  // SECURITY: Don't leak internal license IDs to the webhook caller.
  return apiSuccess({ received: true, handled: true }, { requestId });
}
