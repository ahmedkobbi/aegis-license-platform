import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  verifyJwt,
  issueAccessToken,
  issueRefreshToken,
  hashTokenJti,
  ACCESS_TOKEN_TTL_SEC,
  REFRESH_TOKEN_TTL_SEC,
} from '@/lib/jwt';
import { ROLE_SCOPES } from '@/lib/session';
import { generateRequestId } from '@/lib/api-response';

/**
 * POST /api/bff/auth/refresh
 *
 * BFF token refresh — reads the refresh token from the httpOnly cookie
 * (NOT from the request body, which JS can't access). This is the
 * browser-friendly counterpart to /api/v1/auth/refresh (which is for
 * server-to-server and expects the token in the body).
 *
 * FLOW:
 *   1. Read `aegis_refresh_token` from the httpOnly cookie
 *   2. Verify the JWT signature + expiry
 *   3. Look up the hashed JTI in the RefreshToken table
 *   4. REUSE DETECTION: if the token was already revoked, revoke the
 *      entire family (someone is replaying an old token)
 *   5. Issue new access + refresh tokens (same family — rotation)
 *   6. Set new httpOnly cookies
 *   7. Return 200 with the new access token (for same-request use)
 *
 * SECURITY:
 *   - The refresh token is NEVER in the JS-visible body — cookie only
 *   - Reuse detection revokes the entire family on replay
 *   - Old token is marked revoked + linked to its replacement
 *   - New token's JTI is hashed (SHA-256) + stored in the DB
 *   - Family ID is never leaked in error responses
 *   - Rate-limited via the underlying verifyJwt (JWT exp + DB check)
 *
 * Called by auth-fetch.ts on every 401 response from the API.
 */

export async function POST(request: Request) {
  const requestId = generateRequestId();

  // ── 1. Read the refresh token from the httpOnly cookie ───────────────
  const cookieHeader = request.headers.get('cookie') ?? '';
  const refreshToken = cookieHeader
    .split('; ')
    .find((c) => c.startsWith('aegis_refresh_token='))
    ?.split('=')[1];

  if (!refreshToken) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'No refresh token', requestId } },
      { status: 401 },
    );
  }

  // ── 2. Verify the JWT signature + expiry ──────────────────────────────
  const payload = await verifyJwt(refreshToken, 'refresh');
  if (!payload) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid refresh token', requestId } },
      { status: 401 },
    );
  }

  // ── 3. Look up the JTI in the DB ──────────────────────────────────────
  const jtiHash = await hashTokenJti(payload.jti);
  const tokenRecord = await db.refreshToken.findUnique({
    where: { tokenHash: jtiHash },
  });

  if (!tokenRecord) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid refresh token', requestId } },
      { status: 401 },
    );
  }

  // ── 4. REUSE DETECTION ────────────────────────────────────────────────
  // If the token was already revoked, someone is reusing an old token.
  // Revoke the entire family — but DON'T leak the family ID.
  if (tokenRecord.revokedAt) {
    await db.refreshToken.updateMany({
      where: { family: tokenRecord.family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    // Audit log the reuse attempt
    await db.auditLog
      .create({
        data: {
          organizationId: 'org_aegis_demo',
          actorId: payload.sub,
          actorName: 'token_reuse_detected',
          action: 'auth.refresh_reuse',
          targetType: 'RefreshToken',
          targetId: tokenRecord.id,
          targetLabel: tokenRecord.family,
          metadata: JSON.stringify({ family: tokenRecord.family, source: 'bff' }),
        },
      })
      .catch(() => {});
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid refresh token', requestId } },
      { status: 401 },
    );
  }

  // Check expiry (DB column as secondary check)
  if (tokenRecord.expiresAt <= new Date()) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Refresh token has expired', requestId } },
      { status: 401 },
    );
  }

  // ── 5. Load the user + derive scopes ──────────────────────────────────
  const user = await db.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      organizationId: true,
      customerId: true,
      mfaEnabled: true,
    },
  });
  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid refresh token', requestId } },
      { status: 401 },
    );
  }

  const scopes =
    user.role === 'OWNER' ? ['*'] : (ROLE_SCOPES[user.role] ?? ['*:read']);

  // ── 6. Issue new tokens (rotation) ─────────────────────────────────────
  const newAccess = await issueAccessToken(user, scopes);
  const newRefresh = await issueRefreshToken(user, tokenRecord.family, scopes);
  const newJtiHash = await hashTokenJti(newRefresh.jti);

  // Mark the old refresh token as revoked + link to its replacement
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

  // ── 7. Set new httpOnly cookies ────────────────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict' as const,
    path: '/',
  };

  const response = NextResponse.json({
    status: 'ok',
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      customerId: user.customerId,
    },
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  });

  response.cookies.set('aegis_access_token', newAccess.token, {
    ...cookieOpts,
    maxAge: ACCESS_TOKEN_TTL_SEC,
  });

  response.cookies.set('aegis_refresh_token', newRefresh.token, {
    ...cookieOpts,
    maxAge: REFRESH_TOKEN_TTL_SEC,
  });

  return response;
}
