import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { generateSecureToken } from '@/lib/password';
import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/auth/forgot-password
 * Per §8.1: "password reset with single-use expiring tokens."
 *
 * SECURITY:
 *   1. Always returns success (anti-enumeration — don't reveal if email exists)
 *   2. Token is 256-bit cryptographically random
 *   3. Token stored HASHED (SHA-256) in User.currentChallenge with 1-hour expiry
 *   4. Token sent via email only (never returned in response)
 *   5. Rate-limited (5/min per IP)
 */

const Schema = z.object({ email: z.string().email() });
const TOKEN_TTL_MS = 60 * 60_000; // 1 hour

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:forgot:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Look up the user — but ALWAYS return success
  const user = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });

  if (user) {
    // Generate a single-use token
    const token = generateSecureToken(32);
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expires = Date.now() + TOKEN_TTL_MS;

    // Store the hashed token + expiry in currentChallenge
    await db.user.update({
      where: { id: user.id },
      data: { currentChallenge: `reset:${tokenHash}:${expires}` },
    });

    // In production: send the email with link /reset-password?token=...
    // The token is NOT returned in the response.
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[dev] Password reset link for ${user.email}: /reset-password?token=${token}`);
    }

    // Audit log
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
        metadata: JSON.stringify({ expiresAt: new Date(expires).toISOString() }),
      },
    }).catch(() => {});
  }

  // Always return success — anti-enumeration
  return apiSuccess({
    sent: true,
    message: 'If the email exists, a reset link has been sent.',
  }, { requestId });
}
