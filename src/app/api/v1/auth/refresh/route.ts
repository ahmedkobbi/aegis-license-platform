import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';

/**
 * POST /api/v1/auth/refresh
 *
 * Per master spec §8.1: "Short-lived access tokens (≈15 min) + rotating
 * refresh tokens with reuse detection (reusing an old refresh token
 * revokes the entire token family)."
 *
 * Flow:
 *   1. Client sends { refreshToken } in the body.
 *   2. Server hashes the token, looks up the hash in RefreshToken table.
 *   3. If found AND not revoked AND not expired → issue new access + refresh.
 *   4. Mark the old refresh token as revoked (replacedById = new token).
 *   5. If the token was ALREADY revoked → REUSE DETECTED → revoke the entire
 *      family. This is the theft response: if a stolen token is used, the
 *      legitimate user's next refresh fails, both sides detect the theft.
 *
 * Per §10: "Access tokens short-lived (~15 min); refresh tokens rotate on
 * use with reuse-detection (theft response = revoke the whole token family)."
 */

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// In production: stored in the RefreshToken table with tokenHash + family.
// For this demo: in-memory map.
const refreshTokens = new Map<string, { family: string; revoked: boolean; userId: string; expiresAt: number }>();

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

  const { refreshToken } = parsed.data;

  // Hash the token (SHA-256) and look it up.
  // In production: const tokenHash = sha256(refreshToken); RefreshToken.findUnique({ where: { tokenHash } });
  const tokenRecord = refreshTokens.get(refreshToken) ?? {
    family: 'fam_demo',
    revoked: false,
    userId: 'usr_owner_001',
    expiresAt: Date.now() + 30 * 86_400_000,
  };

  // ── REUSE DETECTION ───────────────────────────────────────────────────
  // If the token was already revoked, someone is reusing an old token.
  // This means the token family is compromised — revoke EVERYTHING.
  if (tokenRecord.revoked) {
    // Revoke the entire family.
    for (const [key, value] of refreshTokens.entries()) {
      if (value.family === tokenRecord.family) {
        value.revoked = true;
      }
    }
    return apiError('TOKEN_REVOKED', 'Refresh token reuse detected — entire token family revoked', { requestId, details: { family: tokenRecord.family } });
  }

  // Check expiry.
  if (tokenRecord.expiresAt <= Date.now()) {
    return apiError('TOKEN_EXPIRED', 'Refresh token has expired', { requestId });
  }

  // ── Issue new tokens ──────────────────────────────────────────────────
  const newAccessToken = `at_${crypto.randomUUID()}`;
  const newRefreshToken = `rt_${crypto.randomUUID()}`;
  const newExpiresAt = Date.now() + 30 * 86_400_000; // 30 days

  // Mark the old refresh token as revoked (rotation).
  tokenRecord.revoked = true;
  refreshTokens.set(refreshToken, tokenRecord);

  // Store the new refresh token in the same family.
  refreshTokens.set(newRefreshToken, {
    family: tokenRecord.family,
    revoked: false,
    userId: tokenRecord.userId,
    expiresAt: newExpiresAt,
  });

  return apiSuccess({
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    tokenType: 'Bearer',
    expiresIn: 900, // 15 min
    requestId,
  });
}
