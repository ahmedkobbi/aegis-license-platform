import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';

/**
 * BFF (Backend-for-Frontend) auth proxy — per master spec §6:
 *   "Thin BFF pattern: Next.js Route Handlers proxy credentials to the
 *    NestJS /auth endpoints and set httpOnly cookies."
 *   "Do NOT duplicate user/password storage in the Next.js apps."
 *
 * The BFF layer:
 *   1. Receives credentials from the frontend
 *   2. Forwards them to the NestJS API (/api/v1/auth/login)
 *   3. Receives JWT access + refresh tokens
 *   4. Stores them in httpOnly, Secure, SameSite=Strict cookies
 *   5. Returns only non-sensitive user info to the frontend
 *
 * The frontend NEVER sees the raw tokens — they're in cookies the browser
 * sends automatically. This is the standard BFF pattern for SPA auth.
 *
 * Per §10: "CSRF protection (double-submit cookie) for the two cookie-based
 * Next.js sessions." — this BFF sets a CSRF token cookie alongside the
 * auth cookies.
 */

const API_BASE = process.env.API_ORIGIN ?? 'http://localhost:4000';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body?.email || !body?.password) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Email and password are required' } },
      { status: 422 },
    );
  }

  // Forward to the NestJS API.
  const apiResponse = await fetch(`${API_BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: body.email, password: body.password }),
  });

  const apiData = await apiResponse.json();

  if (!apiResponse.ok) {
    return NextResponse.json(apiData, { status: apiResponse.status });
  }

  // If MFA is required, return the MFA challenge token (NOT in a cookie).
  if (apiData.data?.status === 'mfa_required') {
    return NextResponse.json({
      status: 'mfa_required',
      mfaToken: apiData.data.mfaToken,
    });
  }

  // Success — set httpOnly cookies for the access + refresh tokens.
  const response = NextResponse.json({
    status: 'ok',
    user: apiData.data?.user,
  });

  // Per §10: "httpOnly cookies" — the frontend can't read these via JS.
  const isProd = process.env.NODE_ENV === 'production';
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict' as const,
    path: '/',
  };

  response.cookies.set('aegis_access_token', apiData.data?.accessToken ?? '', {
    ...cookieOpts,
    maxAge: apiData.data?.expiresIn ?? 900, // 15 min
  });

  response.cookies.set('aegis_refresh_token', apiData.data?.refreshToken ?? '', {
    ...cookieOpts,
    maxAge: 30 * 86_400, // 30 days
  });

  // CSRF double-submit token — a random value stored in a NON-httpOnly cookie
  // that the frontend reads and sends back in the X-CSRF-Token header.
  // Per §10: "CSRF protection (double-submit cookie)."
  const csrfToken = createHash('sha256')
    .update(crypto.randomUUID() + Date.now())
    .digest('hex');

  response.cookies.set('csrf-token', csrfToken, {
    httpOnly: false, // the frontend needs to read this
    secure: isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: 30 * 86_400,
  });

  return response;
}
