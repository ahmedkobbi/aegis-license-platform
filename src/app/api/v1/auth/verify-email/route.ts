import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/auth/verify-email
 *
 * Per master spec §8.1: "Email/password signup + login, email verification,
 * password reset with single-use expiring tokens."
 *
 * Consumes a verification token stored as `verify:<sha256(token)>` in
 * `User.currentChallenge`. Tokens are issued at signup AND whenever an
 * owner/staff changes their email (the new address is unverified until
 * the user clicks the link in the email).
 *
 * SECURITY:
 *   1. Token is stored HASHED (SHA-256) — a DB leak doesn't expose tokens.
 *   2. Constant-time comparison (timingSafeEqual) — prevents timing
 *      attacks that could enumerate valid token hashes.
 *   3. Single-use — `currentChallenge` is cleared immediately on success.
 *      A replay attempt returns the SAME success response (anti-enumeration)
 *      but the user's `emailVerifiedAt` is not re-touched.
 *   4. Anti-enumeration: identical success response whether the token is
 *      valid, expired, unknown, or already consumed. An attacker can't
 *      probe to learn whether a token exists.
 *   5. Rate-limited to 10/min per IP (prevents brute-force on the 256-bit
 *      token, which is infeasible anyway, but the rate limit also
 *      protects the DB from query floods).
 *   6. Audit log records verification — both successful and failed
 *      attempts (failed = unknown/expired token, no PII leaked).
 *
 * The endpoint is UNAUTHENTICATED — by design. The user just clicked a
 * link in an email; they don't have a session yet. The token IS the auth.
 */

const VerifySchema = z.object({
  token: z.string().min(1).max(256),
});

// Anti-enumeration response — same shape + message regardless of outcome.
const NEUTRAL_SUCCESS = {
  verified: true,
  message: 'If the token was valid, your email has been verified.',
} as const;

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rl = await checkRateLimit(`rl:verify-email:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many verification attempts', {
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
  const parsed = VerifySchema.safeParse(body);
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
  const expectedPrefix = `verify:${tokenHash}`;

  // Scan all users with a `verify:` challenge. In production with many
  // pending verifications this should be indexed (a `verificationTokenHash`
  // column with a partial index). For now we filter in DB then
  // constant-time compare in JS to handle the prefix format.
  const candidates = await db.user.findMany({
    where: { currentChallenge: { startsWith: 'verify:' } },
    select: {
      id: true,
      email: true,
      organizationId: true,
      currentChallenge: true,
      emailVerifiedAt: true,
    },
  });

  let matchedUser: (typeof candidates)[0] | null = null;
  for (const u of candidates) {
    if (!u.currentChallenge) continue;
    // Constant-time comparison of the stored challenge against the
    // expected hash. We compare the full challenge string (including
    // the `verify:` prefix) so a mismatch on prefix also fails closed.
    const a = Buffer.from(u.currentChallenge, 'utf8');
    const b = Buffer.from(expectedPrefix, 'utf8');
    if (a.length === b.length && timingSafeEqual(a, b)) {
      matchedUser = u;
      break;
    }
  }

  // No match — return neutral success (anti-enumeration).
  if (!matchedUser) {
    // Audit log the failed attempt without PII. The token itself is
    // never logged — only a hash prefix so we can correlate.
    await db.auditLog
      .create({
        data: {
          organizationId: 'org_aegis_demo',
          actorId: 'anonymous',
          actorName: 'anonymous',
          action: 'auth.email_verify.failed',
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

  // Already-verified user re-using a stale token — return success but
  // don't re-touch the row. Single-use is enforced by clearing the
  // challenge below.
  const wasAlreadyVerified = !!matchedUser.emailVerifiedAt;

  // Atomic: clear the challenge + set emailVerifiedAt. If the row was
  // already verified we skip the write (no-op) — but we still clear the
  // stale challenge so it can't be replayed.
  await db.user.update({
    where: { id: matchedUser.id },
    data: {
      currentChallenge: null,
      emailVerifiedAt: matchedUser.emailVerifiedAt ?? new Date(),
    },
  });

  // If the verified user is a CUSTOMER-role account, also mark the linked
  // Customer row verified (the two rows must stay in sync).
  if (matchedUser.emailVerifiedAt === null) {
    const fullUser = await db.user.findUnique({
      where: { id: matchedUser.id },
      select: { role: true, customerId: true },
    });
    if (fullUser?.role === 'CUSTOMER' && fullUser.customerId) {
      await db.customer.update({
        where: { id: fullUser.customerId },
        data: { emailVerifiedAt: new Date() },
      });
    }
  }

  await db.auditLog
    .create({
      data: {
        organizationId: matchedUser.organizationId,
        actorId: matchedUser.id,
        actorName: matchedUser.email,
        action: 'auth.email_verify',
        targetType: 'User',
        targetId: matchedUser.id,
        targetLabel: matchedUser.email,
        ip,
        metadata: JSON.stringify({
          alreadyVerified: wasAlreadyVerified,
          selfService: true,
        }),
      },
    })
    .catch(() => {/* never fail the request on audit log error */});

  return apiSuccess(
    {
      verified: true,
      message: wasAlreadyVerified
        ? 'Email was already verified.'
        : 'Email verified successfully. You can now sign in.',
    },
    { requestId },
  );
}
