import { NextResponse } from 'next/server';
import { verifyJwt, hashTokenJti } from '@/lib/jwt';
import { revokeJti } from '@/lib/session';
import { db } from '@/lib/db';

/**
 * POST /api/bff/auth/logout
 *
 * Clears all auth cookies AND revokes the refresh token in the DB.
 * The access token's JTI is also added to the in-memory revocation set
 * so it can't be used even before it expires.
 *
 * SECURITY:
 *   - Refresh token revoked in DB (can't be used for rotation)
 *   - Access token JTI revoked in-memory (can't be used until expiry)
 *   - All cookies cleared with proper attributes
 *   - Audit log records the logout
 */

export async function POST(request: Request) {
  const cookieHeader = request.headers.get('cookie') ?? '';

  // Extract both tokens
  const accessToken = cookieHeader
    .split('; ')
    .find((c) => c.startsWith('aegis_access_token='))
    ?.split('=')[1];
  const refreshToken = cookieHeader
    .split('; ')
    .find((c) => c.startsWith('aegis_refresh_token='))
    ?.split('=')[1];

  // ── Revoke the access token's JTI ─────────────────────────────────────
  if (accessToken) {
    const payload = await verifyJwt(accessToken, 'access');
    if (payload) {
      revokeJti(payload.jti);
    }
  }

  // ── Revoke the refresh token in the DB ────────────────────────────────
  if (refreshToken) {
    const refreshPayload = await verifyJwt(refreshToken, 'refresh');
    if (refreshPayload) {
      const jtiHash = await hashTokenJti(refreshPayload.jti);
      await db.refreshToken.updateMany({
        where: { tokenHash: jtiHash, revokedAt: null },
        data: { revokedAt: new Date() },
      }).catch(() => {/* don't fail logout if DB is unavailable */});

      // Audit log
      await db.auditLog.create({
        data: {
          organizationId: refreshPayload.org,
          actorId: refreshPayload.sub,
          actorName: 'auth.logout',
          action: 'auth.logout',
          targetType: 'User',
          targetId: refreshPayload.sub,
          targetLabel: 'session ended',
          ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
          metadata: JSON.stringify({ family: refreshPayload.family }),
        },
      }).catch(() => {});
    }
  }

  // ── Clear all auth cookies ────────────────────────────────────────────
  const response = NextResponse.json({ success: true });
  const isProd = process.env.NODE_ENV === 'production';
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict' as const,
    path: '/',
    maxAge: 0, // immediately expire
  };

  response.cookies.set('aegis_access_token', '', cookieOpts);
  response.cookies.set('aegis_refresh_token', '', cookieOpts);
  response.cookies.set('csrf-token', '', { ...cookieOpts, httpOnly: false });

  return response;
}
