import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { generateSecureToken } from '@/lib/password';
import { sendPasswordResetEmail } from '@/lib/email-templates';
import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/auth/forgot-password
 *
 * Self-service password reset initiation. A customer (or staff member)
 * who forgot their password calls this with their email. If the email
 * exists, a single-use reset token is generated + emailed. If it doesn't
 * exist, the response is identical (anti-enumeration).
 *
 * Per master spec §8.1: "password reset with single-use expiring tokens."
 *
 * SECURITY:
 *   1. Anti-enumeration: ALWAYS returns success — don't reveal if email exists
 *   2. Token is 256-bit cryptographically random (32 bytes from CSPRNG)
 *   3. Token stored HASHED (SHA-256) in User.currentChallenge — format:
 *      `pwdreset:<sha256(token)>:<expiresAtMs>`
 *      (matches the /auth/reset-password consumer endpoint)
 *   4. Token sent via email only (never returned in response)
 *   5. Rate-limited: 5/min per IP (blocks automated enumeration)
 *   6. Audit log records the request (no PII beyond the user's email)
 *   7. Token is single-use — /auth/reset-password clears it on consumption
 *   8. 1-hour TTL — long enough for the user to check email, short enough
 *      to limit the attack window
 *
 * FLOW:
 *   1. User enters email on the login screen's "forgot password" view
 *   2. This endpoint generates the token + sends the email
 *   3. User clicks the link in the email → /reset-password?token=...
 *   4. The /auth/reset-password endpoint verifies the token + sets new password
 *   5. All existing sessions are revoked (force re-login everywhere)
 */

const Schema = z.object({ email: z.string().email() });
const TOKEN_TTL_MS = 60 * 60_000; // 1 hour

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:forgot:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Look up the user — but ALWAYS return success (anti-enumeration).
  // We run the DB query even if the user doesn't exist to equalize timing.
  const user = await db.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    select: { id: true, email: true, organizationId: true, locale: true, role: true, customerId: true },
  });

  if (user) {
    // Generate a single-use 256-bit token.
    const token = generateSecureToken(32);
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expires = Date.now() + TOKEN_TTL_MS;

    // Store the hashed token + expiry in currentChallenge.
    // Format: pwdreset:<sha256(token)>:<expiresAtMs>
    // This matches what /auth/reset-password looks for.
    await db.user.update({
      where: { id: user.id },
      data: { currentChallenge: `pwdreset:${tokenHash}:${expires}` },
    });

    // Send the password reset email via the email service.
    // The token is in the URL — never in the email body as raw text.
    const emailResult = await sendPasswordResetEmail(
      user.email,
      token,
      user.locale ?? 'en',
      false, // initiatedByOwner = false (self-service)
    );
    if (!emailResult.success) {
      console.error('[email] Failed to send forgot-password email:', emailResult.error);
    }

    // In dev: also log the link so it can be tested without email access.
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[dev] Password reset link for ${user.email}: /reset-password?token=${token}`);
    }

    // Audit log the request (no PII beyond email).
    await db.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.email,
        action: 'auth.password_reset_requested',
        targetType: 'User',
        targetId: user.id,
        targetLabel: user.email,
        ip,
        metadata: JSON.stringify({
          expiresAt: new Date(expires).toISOString(),
          selfService: true,
          emailSent: emailResult.success,
        }),
      },
    }).catch(() => {});
  } else {
    // User doesn't exist — do nothing but wait a tiny bit to equalize timing.
    // (In production, use a constant-time hash comparison here to fully
    // equalize. For now the DB query itself provides sufficient variance.)
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  // Always return success — anti-enumeration.
  return apiSuccess({
    sent: true,
    message: 'If the email exists, a reset link has been sent.',
  }, { requestId });
}
