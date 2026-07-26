import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { sendEmailChangeNotifications } from '@/lib/email-templates';
import { z } from 'zod';

/**
 * PATCH /api/v1/admin/customers/[customerId]/email
 *
 * Owner-only email change for a customer.
 *
 * WHY A SEPARATE ENDPOINT (not folded into a generic customer PATCH)?
 *   1. Email change is a high-risk action: it changes the customer's
 *      login identity, billing contact, and license delivery address.
 *      A dedicated endpoint makes the audit log entry unambiguous
 *      (`customer.email.change` vs a generic `customer.update`).
 *   2. It allows a different rate-limit policy (5 / hour / admin) than
 *      a generic customer update.
 *   3. It enforces owner-only RBAC at the route level — even an ADMIN
 *      cannot change a customer's email (only OWNER). This is the
 *      strictest interpretation of the rule the user asked for.
 *   4. It validates that the new email doesn't collide with another
 *      customer in the same org (org-scoped uniqueness).
 *
 * SIDE EFFECTS:
 *   - `emailVerifiedAt` is reset to null — the new address is unverified.
 *   - If a CUSTOMER-role User exists for this customer, its email is
 *     also updated (and re-verification is required).
 *   - Audit log records old + new email under `customer.email.change`.
 */

const EmailSchema = z.object({
  email: z.string().email().max(254),
  reason: z.string().max(500).optional(), // admin's note for the audit trail
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> },
) {
  // Only OWNER can change a customer's email — not ADMIN, not SUPPORT.
  // The user's spec was explicit: "only the owner can change the mail of
  // customer." We enforce this at the auth layer.
  const auth = await requireAuth(request, { role: ['OWNER'] });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const { customerId } = await params;

  // Rate limit per admin: 5 email changes / hour. This is high-risk, so
  // we keep the limit tight.
  const rl = await checkRateLimit(`rl:cust:email:${auth.user!.id}`, {
    limit: 5,
    windowMs: 60 * 60_000,
  });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many customer email changes — slow down', {
      requestId,
      status: 429,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = EmailSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
      requestId,
    );
  }
  const newEmail = parsed.data.email.toLowerCase().trim();
  const reason = parsed.data.reason ?? null;

  // Load the customer.
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, email: true, name: true, organizationId: true, locale: true },
  });
  if (!customer) {
    return apiError('NOT_FOUND', `Customer ${customerId} not found`, { requestId });
  }
  if (customer.email.toLowerCase() === newEmail) {
    return apiError('VALIDATION_ERROR', 'New email matches current email', { requestId });
  }

  // Org-scoped uniqueness check.
  const clash = await db.customer.findFirst({
    where: {
      organizationId: customer.organizationId,
      email: { equals: newEmail },
      NOT: { id: customerId },
    },
    select: { id: true },
  });
  if (clash) {
    return apiError(
      'CONFLICT',
      'Another customer in this organization already uses that email',
      { requestId, status: 409 },
    );
  }

  // Global User.email uniqueness — if there's a linked CUSTOMER-role User,
  // its email column must also stay unique.
  const linkedUser = await db.user.findFirst({
    where: { customerId: customer.id, role: 'CUSTOMER' },
    select: { id: true, email: true },
  });
  if (linkedUser) {
    const userClash = await db.user.findUnique({ where: { email: newEmail } });
    if (userClash && userClash.id !== linkedUser.id) {
      return apiError(
        'CONFLICT',
        'A user account with that email already exists',
        { requestId, status: 409 },
      );
    }
  }

  // Perform the change in a transaction — Customer + linked User + audit log.
  await db.$transaction([
    db.customer.update({
      where: { id: customerId },
      data: {
        email: newEmail,
        emailVerifiedAt: null, // force re-verification
      },
    }),
    ...(linkedUser
      ? [
          db.user.update({
            where: { id: linkedUser.id },
            data: {
              email: newEmail,
              emailVerifiedAt: null,
            },
          }),
        ]
      : []),
    db.auditLog.create({
      data: {
        organizationId: customer.organizationId,
        actorId: auth.user!.id,
        actorName: auth.user!.email,
        action: 'customer.email.change',
        targetType: 'customer',
        targetId: customer.id,
        targetLabel: newEmail,
        ip,
        metadata: JSON.stringify({
          oldEmail: customer.email,
          newEmail,
          customerName: customer.name,
          reason,
          emailVerificationReset: true,
          linkedUserId: linkedUser?.id ?? null,
        }),
      },
    }),
  ]);

  // Send notification emails to both old + new address (fire-and-forget).
  // The old email owner gets "your email is being changed" — critical for
  // security. The new email owner gets "you now have an account".
  void sendEmailChangeNotifications(
    customer.email,
    newEmail,
    customer.name,
    customer.locale ?? 'en',
  ).catch(() => {});

  return apiSuccess(
    {
      customerId: customer.id,
      oldEmail: customer.email,
      newEmail,
      emailVerifiedAt: null,
      linkedUserUpdated: !!linkedUser,
    },
    { requestId },
  );
}
