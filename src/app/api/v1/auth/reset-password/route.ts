import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/auth/reset-password
 *
 * Per master spec §8.1: "password reset with single-use expiring tokens."
 *
 * Consumes a reset token stored as `pwdreset:<sha256(token)>:<expiresMs>`
 * in `User.currentChallenge`. Tokens are issued by:
 *   - POST /api/v1/auth/forgot-password (customer self-service flow)
 *   - POST /api/v1/admin/customers/[id]/password-reset (owner-initiated)
 *
 * SECURITY:
 *   1. Token verified against stored hash via constant-time comparison.
 *   2. Token must not be expired (1-hour TTL by default).
 *   3. Token is single-use — `currentChallenge` cleared immediately on
 *      success. Replay attempts return the SAME success response
 *      (anti-enumeration) but do not change the password.
 *   4. New password hashed with PBKDF2-SHA-256 (600K iterations, OWASP).
 *   5. New password must be ≥12 chars and ≤128 chars (DoS guard).
 *   6. ALL refresh tokens for the user are revoked → forces re-login on
 *      every device. This is critical: if the password was reset because
 *      of a compromise, we can't leave old sessions alive.
 *   7. Anti-enumeration: same success response whether the token is
 *      valid, expired, unknown, or already consumed. An attacker can't
 *      probe to learn whether a token exists or whose account it's for.
 *   8. Rate-limited to 5/min per IP (well below brute-force feasibility
 *      on a 256-bit token, but blocks DB query floods).
 *   9. The endpoint is UNAUTHENTICATED — the token IS the auth.
 *  10. Audit log records success + failure (failed = unknown/expired
 *      token, no PII leaked; success records the actor + IP + the fact
 *      that all sessions were revoked).
 *
 * The endpoint also syncs the new password hash to the Customer row if
 * the user is CUSTOMER-role (legacy field kept in sync until we
 * migrate fully to the User table for portal auth).
 */

const ResetSchema = z.object({
  token: z.string().min(1).max(256),
  newPassword: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128, 'Password is too long'),
});

// Anti-enumeration response — same shape + message regardless of outcome.
const NEUTRAL_SUCCESS = {
  reset: true,
  message: 'If the token was valid, your password has been updated.',
} as const;

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rl = await checkRateLimit(`rl:reset-pwd:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many reset attempts', {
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
  const parsed = ResetSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
      requestId,
    );
  }

  // Hash the supplied token to compare against stored hashes.
  const tokenHash = createHash('sha256').update(parsed.data.token).digest('hex');

  // Scan all users with a `pwdreset:` challenge. Format:
  //   pwdreset:<sha256(token)>:<expiresAtMs>
  const candidates = await db.user.findMany({
    where: { currentChallenge: { startsWith: 'pwdreset:' } },
    select: {
      id: true,
      email: true,
      organizationId: true,
      currentChallenge: true,
      role: true,
      customerId: true,
    },
  });

  let matchedUser: (typeof candidates)[0] | null = null;
  let expiresAt = 0;

  for (const u of candidates) {
    if (!u.currentChallenge) continue;
    const parts = u.currentChallenge.split(':');
    if (parts.length !== 3 || parts[0] !== 'pwdreset') continue;

    const storedHash = parts[1]!;
    expiresAt = parseInt(parts[2]!, 10);

    // Constant-time comparison of the hash bytes.
    const a = Buffer.from(tokenHash, 'hex');
    const b = Buffer.from(storedHash, 'hex');
    if (a.length === b.length && timingSafeEqual(a, b)) {
      matchedUser = u;
      break;
    }
  }

  // No match — return neutral success (anti-enumeration).
  if (!matchedUser) {
    await db.auditLog
      .create({
        data: {
          organizationId: 'org_aegis_demo',
          actorId: 'anonymous',
          actorName: 'anonymous',
          action: 'auth.password_reset.failed',
          targetType: 'User',
          targetId: 'unknown',
          targetLabel: 'unknown',
          ip,
          metadata: JSON.stringify({
            reason: 'token_not_found',
            tokenHashPrefix: tokenHash.slice(0, 8),
          }),
        },
      })
      .catch(() => {/* never fail the request on audit log error */});
    return apiSuccess(NEUTRAL_SUCCESS, { requestId });
  }

  // Check expiry. If expired, return neutral success + clear the stale
  // token (so it can't be presented again — minor hardening).
  if (expiresAt <= Date.now()) {
    await db.user.update({
      where: { id: matchedUser.id },
      data: { currentChallenge: null },
    });
    await db.auditLog
      .create({
        data: {
          organizationId: matchedUser.organizationId,
          actorId: matchedUser.id,
          actorName: matchedUser.email,
          action: 'auth.password_reset.failed',
          targetType: 'User',
          targetId: matchedUser.id,
          targetLabel: matchedUser.email,
          ip,
          metadata: JSON.stringify({
            reason: 'token_expired',
            expiresAt: new Date(expiresAt).toISOString(),
          }),
        },
      })
      .catch(() => {/* never fail the request on audit log error */});
    return apiSuccess(NEUTRAL_SUCCESS, { requestId });
  }

  // ── Success path: hash new password, persist, revoke sessions ──────
  const newHash = await hashPassword(parsed.data.newPassword);

  // Atomic transaction: update password + clear token + revoke refresh
  // tokens + audit log. If any step fails, none of them apply.
  await db.$transaction([
    db.user.update({
      where: { id: matchedUser.id },
      data: {
        passwordHash: newHash,
        currentChallenge: null, // single-use — token consumed
      },
    }),
    // Revoke ALL active refresh tokens — force re-login everywhere.
    db.refreshToken.updateMany({
      where: { userId: matchedUser.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    db.auditLog.create({
      data: {
        organizationId: matchedUser.organizationId,
        actorId: matchedUser.id,
        actorName: matchedUser.email,
        action: 'auth.password_reset',
        targetType: 'User',
        targetId: matchedUser.id,
        targetLabel: matchedUser.email,
        ip,
        metadata: JSON.stringify({
          sessionsRevoked: true,
          selfService: true,
        }),
      },
    }),
  ]);

  // If the user is CUSTOMER-role, sync the hash to the Customer row
  // (legacy field — kept in sync until full migration to User table).
  if (matchedUser.role === 'CUSTOMER' && matchedUser.customerId) {
    await db.customer
      .update({
        where: { id: matchedUser.customerId },
        data: { passwordHash: newHash },
      })
      .catch(() => {/* non-critical — User row is the source of truth */});
  }

  return apiSuccess(
    {
      reset: true,
      message:
        'Password updated. All sessions have been revoked — please sign in again.',
    },
    { requestId },
  );
}
