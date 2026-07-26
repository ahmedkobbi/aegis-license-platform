import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { sendPasswordResetEmail } from '@/lib/email-templates';
import { createHash, randomBytes } from 'node:crypto';

/**
 * POST /api/v1/admin/customers/[customerId]/password-reset
 *
 * Owner/Admin initiates a password reset for a customer.
 *
 * WHY NOT LET THE OWNER SET THE NEW PASSWORD DIRECTLY?
 *   1. **Non-repudiation**: if an owner sets a customer's password, the
 *      owner knows the password. They could then log in AS the customer
 *      from another device — undetectable impersonation. With a reset-
 *      token flow, the owner never sees the new password.
 *   2. **Audit trail**: every password reset goes through a single-use,
 *      expiring token. The audit log captures: who initiated, when the
 *      token was issued, when (if ever) it was redeemed, from what IP.
 *   3. **Customer consent**: the customer must click the link in their
 *      email, proving control of the email address before the password
 *      changes. This is the OWASP pattern.
 *
 * FLOW:
 *   1. Owner/Admin calls this endpoint.
 *   2. We generate a single-use token (32 bytes random, base64url).
 *   3. We store SHA-256(token) in `User.currentChallenge` with prefix
 *      `pwdreset:`. TTL = 1 hour.
 *   4. The token is NOT returned — only "sent via email" (in production).
 *      For dev/demo, we log it server-side so you can paste it into a
 *      /reset-password form.
 *   5. Audit log: `customer.password_reset.initiated`.
 *
 * The actual password change happens via the existing
 * /api/v1/auth/reset-password endpoint, which validates the token.
 */

export async function POST(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> },
) {
  // OWNER or ADMIN can initiate. (OWNER-only would be too strict — admins
  // routinely handle support tickets where a password reset is needed.)
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const { customerId } = await params;

  // Rate limit: 3 resets / hour / admin. Tight — this is high-risk.
  const rl = await checkRateLimit(`rl:cust:pwdreset:${auth.user!.id}`, {
    limit: 3,
    windowMs: 60 * 60_000,
  });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many reset initiations — slow down', {
      requestId,
      status: 429,
    });
  }

  // Load the customer + linked user.
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, email: true, name: true, organizationId: true, locale: true },
  });
  if (!customer) {
    return apiError('NOT_FOUND', `Customer ${customerId} not found`, { requestId });
  }
  const linkedUser = await db.user.findFirst({
    where: { customerId: customer.id, role: 'CUSTOMER' },
    select: { id: true },
  });
  if (!linkedUser) {
    return apiError(
      'PRECONDITION_FAILED',
      'Customer has no portal account — invite them first',
      { requestId, status: 412 },
    );
  }

  // Generate the token. 32 bytes = 256 bits of entropy — brute-force
  // resistant even at 10^9 attempts/sec.
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  // Store the hash with a TTL marker. The reset-password endpoint reads
  // this and verifies the timestamp.
  const expiresAt = Date.now() + 60 * 60_000; // 1 hour
  const challenge = `pwdreset:${tokenHash}:${expiresAt}`;

  await db.$transaction([
    db.user.update({
      where: { id: linkedUser.id },
      data: { currentChallenge: challenge },
    }),
    db.auditLog.create({
      data: {
        organizationId: customer.organizationId,
        actorId: auth.user!.id,
        actorName: auth.user!.email,
        action: 'customer.password_reset.initiated',
        targetType: 'customer',
        targetId: customer.id,
        targetLabel: customer.email,
        ip,
        metadata: JSON.stringify({
          customerName: customer.name,
          linkedUserId: linkedUser.id,
          expiresAt: new Date(expiresAt).toISOString(),
          // NOTE: token value is NOT stored here — only its hash.
        }),
      },
    }),
  ]);

  // Send the password reset email via the email service (Resend in prod,
  // console fallback in dev). The token is in the URL — never in the body.
  const emailResult = await sendPasswordResetEmail(
    customer.email,
    token,
    customer.locale,
    true, // initiatedByOwner
  );
  // In dev: also log the link so it can be tested without email access.
  if (process.env.NODE_ENV !== 'production') {
    console.log(
      `[dev] Password reset link for ${customer.email}: /reset-password?token=${token}`,
    );
  }
  // Log email send result for debugging (don't fail the request if email fails).
  if (!emailResult.success) {
    console.error('[email] Failed to send password reset email:', emailResult.error);
  }

  return apiSuccess(
    {
      customerId: customer.id,
      initiated: true,
      expiresAt: new Date(expiresAt).toISOString(),
      // Don't return the token — it's "sent via email" only.
      message: 'Password reset email sent to the customer.',
    },
    { requestId },
  );
}
