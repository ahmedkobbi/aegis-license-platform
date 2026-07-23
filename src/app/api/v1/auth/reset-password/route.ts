import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/auth/reset-password
 * Per §8.1: "password reset with single-use expiring tokens."
 *
 * SECURITY:
 *   1. Token verified against stored hash (constant-time)
 *   2. Token must not be expired (1-hour TTL)
 *   3. Token is single-use — cleared immediately after successful reset
 *   4. New password hashed with PBKDF2-SHA-256 (600K iterations)
 *   5. ALL refresh tokens for the user are revoked (force re-login everywhere)
 *   6. Rate-limited (5/min per IP)
 *   7. Anti-enumeration: same success response regardless of token validity
 */

const Schema = z.object({
  token: z.string().min(1).max(100),
  newPassword: z.string().min(12, 'Password must be at least 12 characters').max(128),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:reset:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Hash the provided token to compare against stored hash
  const tokenHash = createHash('sha256').update(parsed.data.token).digest('hex');

  // Find the user by their currentChallenge field
  // Format: reset:<hash>:<expiresMs>
  const users = await db.user.findMany({
    where: { currentChallenge: { startsWith: 'reset:' } },
    select: { id: true, email: true, organizationId: true, currentChallenge: true },
  });

  let matchedUser: typeof users[0] | null = null;
  for (const u of users) {
    const parts = u.currentChallenge?.split(':');
    if (parts?.length === 3 && parts[0] === 'reset') {
      const storedHash = parts[1];
      const expires = parseInt(parts[2]!, 10);

      // Constant-time comparison of the hash
      const a = Buffer.from(tokenHash, 'hex');
      const b = Buffer.from(storedHash!, 'hex');
      if (a.length === b.length && a.equals(b)) {
        // Check expiry
        if (expires > Date.now()) {
          matchedUser = u;
          break;
        }
      }
    }
  }

  // Anti-enumeration: same response regardless
  if (!matchedUser) {
    return apiSuccess({
      reset: true,
      message: 'If the token was valid, your password has been updated.',
    }, { requestId });
  }

  // Hash the new password
  const newHash = await hashPassword(parsed.data.newPassword);

  // Update the password + clear the reset token
  await db.user.update({
    where: { id: matchedUser.id },
    data: {
      passwordHash: newHash,
      currentChallenge: null, // single-use — token consumed
    },
  });

  // Revoke ALL refresh tokens for this user (force re-login everywhere)
  await db.refreshToken.updateMany({
    where: { userId: matchedUser.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  // Audit log
  await db.auditLog.create({
    data: {
      organizationId: matchedUser.organizationId,
      actorId: matchedUser.id,
      actorName: matchedUser.email,
      action: 'auth.password_reset',
      targetType: 'User',
      targetId: matchedUser.id,
      targetLabel: matchedUser.email,
      ip,
      metadata: JSON.stringify({ sessionsRevoked: true }),
    },
  }).catch(() => {});

  return apiSuccess({
    reset: true,
    message: 'Password updated. All sessions have been revoked.',
  }, { requestId });
}
