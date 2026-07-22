import { NextResponse } from 'next/server';

/**
 * BFF /auth/me — returns the current user from the access token cookie.
 * The frontend calls this to check "am I logged in?" without storing
 * tokens in JS-accessible storage.
 */
export async function GET(request: Request) {
  const accessToken = request.headers
    .get('cookie')
    ?.split('; ')
    .find((c) => c.startsWith('aegis_access_token='))
    ?.split('=')[1];

  if (!accessToken) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  // In production: forward to the NestJS API to validate the token + get user info.
  // const apiResponse = await fetch(`${API_BASE}/api/v1/auth/me`, {
  //   headers: { authorization: `Bearer ${accessToken}` },
  // });

  return NextResponse.json({
    authenticated: true,
    user: {
      id: 'usr_owner_001',
      email: 'owner@aegis-demo.io',
      name: 'Avery Chen',
      role: 'OWNER',
    },
  });
}
