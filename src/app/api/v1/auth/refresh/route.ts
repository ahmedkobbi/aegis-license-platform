import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { verifyJwt, issueAccessToken, issueRefreshToken, hashTokenJti, ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_SEC } from '@/lib/jwt';
import { revokeJti } from '@/lib/session';
import { createHash } from 'node:crypto';

/**
 * POST /api/v1/auth/refresh
 *
 * Per master spec §8.1 + §10:
 *   "Short-lived access tokens (≈15 min) + rotating refresh tokens with
 *    reuse detection (reusing an old refresh token revokes the entire
 *    token family)."
 *
 * SECURITY:
 *   1. Tokens are signed JWTs (HS256) — verifiable without DB lookup
 *   2. The JTI is hashed (SHA-256) + stored in the RefreshToken table
 *   3. Family ID is never leaked in error responses
 *   4. Reuse detection: if a revoked token is presented, revoke the entire family
 *   5. Rotation: old token is revoked, new token issued with same family
 */

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rl = await checkRateLimit(`rl:refresh:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = RefreshSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  // ── Verify the JWT signature + expiry ────────────────────────────────
  const payload = await verifyJwt(parsed.data.refreshToken, 'refresh');
  if (!payload) {
    return apiError('UNAUTHORIZED', 'Invalid refresh token', { requestId });
  }

  // ── Look up the JTI in the DB (hashed) ───────────────────────────────
  const jtiHash = await hashTokenJti(payload.jti);
  const tokenRecord = await db.refreshToken.findUnique({
    where: { tokenHash: jtiHash },
  });

  // SECURITY: unknown token = 401. Never create a fallback.
  if (!tokenRecord) {
    return apiError('UNAUTHORIZED', 'Invalid refresh token', { requestId });
  }

  // ── REUSE DETECTION ───────────────────────────────────────────────────
  // If the token was already revoked, someone is reusing an old token.
  // Revoke the entire family — but DON'T leak the family ID.
  if (tokenRecord.revokedAt) {
    // Revoke the entire family.
    await db.refreshToken.updateMany({
      where: { family: tokenRecord.family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    // Audit log the reuse attempt
    await db.auditLog.create({
      data: {
        organizationId: 'org_aegis_demo',
        actorId: payload.sub,
        actorName: 'token_reuse_detected',
        action: 'auth.refresh_reuse',
        targetType: 'RefreshToken',
        targetId: tokenRecord.id,
        targetLabel: tokenRecord.family,
        ip,
        metadata: JSON.stringify({ family: tokenRecord.family, jti: payload.jti.slice(0, 8) }),
      },
    }).catch(() => {/* don't fail the request if audit log fails */});
    return apiError('UNAUTHORIZED', 'Invalid refresh token', { requestId });
  }

  // Check expiry (DB column as secondary check — JWT exp is primary)
  if (tokenRecord.expiresAt <= new Date()) {
    return apiError('UNAUTHORIZED', 'Refresh token has expired', { requestId });
  }

  // ── Issue new tokens (rotation) ───────────────────────────────────────
  const user = await db.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, organizationId: true, role: true, email: true },
  });
  if (!user) {
    return apiError('UNAUTHORIZED', 'Invalid refresh token', { requestId });
  }

  const newAccess = await issueAccessToken(user, payload.scopes);
  const newRefresh = await issueRefreshToken(user, tokenRecord.family, payload.scopes);
  const newJtiHash = await hashTokenJti(newRefresh.jti);

  // Mark the old refresh token as revoked (rotation) + link to its replacement
  await db.refreshToken.update({
    where: { id: tokenRecord.id },
    data: {
      revokedAt: new Date(),
      replacedById: newRefresh.jti,
    },
  });

  // Store the NEW token's hashed JTI
  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: newJtiHash,
      family: tokenRecord.family,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000),
    },
  });

  return apiSuccess({
    accessToken: newAccess.token,
    refreshToken: newRefresh.token,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  }, { requestId });
}
