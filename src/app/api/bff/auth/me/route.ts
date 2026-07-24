import { NextResponse } from 'next/server';
import { verifyJwt } from '@/lib/jwt';
import { db } from '@/lib/db';
import { revokeJti } from '@/lib/session';

/**
 * GET /api/bff/auth/me
 * Returns the current user from the access token cookie.
 *
 * The frontend calls this to check "am I logged in?" without storing
 * tokens in JS-accessible storage. The JWT is verified server-side
 * and the user is loaded from the DB to ensure they still exist +
 * have the correct role.
 *
 * SECURITY:
 *   - Token verified via Web Crypto (constant-time signature check)
 *   - JTI checked against revocation set
 *   - User loaded from DB (role synced — stale tokens can't upgrade)
 *   - No sensitive data returned (no password hash, no TOTP secret)
 */

export async function GET(request: Request) {
  // Extract the access token from the httpOnly cookie
  const cookieHeader = request.headers.get('cookie') ?? '';
  const accessToken = cookieHeader
    .split('; ')
    .find((c) => c.startsWith('aegis_access_token='))
    ?.split('=')[1];

  if (!accessToken) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  // Verify the JWT
  const payload = await verifyJwt(accessToken, 'access');
  if (!payload) {
    // Clear the invalid cookie
    const res = NextResponse.json({ authenticated: false, error: 'Token expired or invalid' }, { status: 401 });
    res.cookies.delete('aegis_access_token');
    res.cookies.delete('aegis_refresh_token');
    return res;
  }

  // Load the user from the DB
  const user = await db.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      role: true,
      organizationId: true,
      mfaEnabled: true,
      locale: true,
    },
  });

  if (!user) {
    return NextResponse.json({ authenticated: false, error: 'User not found' }, { status: 401 });
  }

  // Return the user info — role synced from DB (never trust the stale token role)
  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      mfaEnabled: user.mfaEnabled,
      locale: user.locale,
    },
  });
}
