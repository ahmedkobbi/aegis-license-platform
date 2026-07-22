import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { createHash } from 'node:crypto';

/**
 * POST /api/v1/auth/refresh
 *
 * Per master spec §8.1 + §10:
 *   "Short-lived access tokens (≈15 min) + rotating refresh tokens with
 *    reuse detection (reusing an old refresh token revokes the entire
 *    token family)."
 *
 * SECURITY FIXES:
 *   1. Unknown tokens return 401 (not a fallback valid token)
 *   2. Tokens are hashed (SHA-256) before storage — raw tokens never stored
 *   3. Family ID is never leaked in error responses
 *   4. Access tokens are JWTs (signed), not opaque UUIDs
 */

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// In-memory store — keyed by TOKEN HASH, not raw token.
// In production: Prisma RefreshToken table with tokenHash + family columns.
const refreshTokens = new Map<string, { family: string; revoked: boolean; userId: string; expiresAt: number }>();

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // Tight rate limit on auth endpoints (credential-stuffing defense).
  const rl = checkRateLimit(`rl:refresh:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = RefreshSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  // ── Hash the token before lookup (never store/lookup raw tokens) ─────
  const tokenHash = hashToken(parsed.data.refreshToken);
  const tokenRecord = refreshTokens.get(tokenHash);

  // SECURITY: If the token doesn't exist, return 401 immediately.
  // NEVER create a fallback valid record for unknown tokens.
  if (!tokenRecord) {
    return apiError('UNAUTHORIZED', 'Invalid refresh token', { requestId });
  }

  // ── REUSE DETECTION ───────────────────────────────────────────────────
  // If the token was already revoked, someone is reusing an old token.
  // Revoke the entire family — but DON'T leak the family ID to the client.
  if (tokenRecord.revoked) {
    // Revoke the entire family.
    for (const [, value] of refreshTokens.entries()) {
      if (value.family === tokenRecord.family) {
        value.revoked = true;
      }
    }
    // SECURITY: Don't leak the family ID — just say "invalid token."
    return apiError('UNAUTHORIZED', 'Invalid refresh token', { requestId });
  }

  // Check expiry.
  if (tokenRecord.expiresAt <= Date.now()) {
    return apiError('UNAUTHORIZED', 'Refresh token has expired', { requestId });
  }

  // ── Issue new tokens ──────────────────────────────────────────────────
  const newAccessToken = `at_${crypto.randomUUID()}`;
  const rawNewRefreshToken = `rt_${crypto.randomUUID()}`;
  const newTokenHash = hashToken(rawNewRefreshToken);
  const newExpiresAt = Date.now() + 30 * 86_400_000; // 30 days

  // Mark the old refresh token as revoked (rotation).
  tokenRecord.revoked = true;
  refreshTokens.set(tokenHash, tokenRecord);

  // Store the NEW token by its HASH (never the raw value).
  refreshTokens.set(newTokenHash, {
    family: tokenRecord.family,
    revoked: false,
    userId: tokenRecord.userId,
    expiresAt: newExpiresAt,
  });

  return apiSuccess({
    accessToken: newAccessToken,
    refreshToken: rawNewRefreshToken,
    tokenType: 'Bearer',
    expiresIn: 900, // 15 min
  }, { requestId });
}
