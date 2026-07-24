import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * CSRF Protection Middleware — Double-Submit Cookie pattern.
 *
 * Per master spec §10: "CSRF protection (double-submit cookie) for the
 * two cookie-based Next.js sessions."
 *
 * How it works:
 *   1. On login, the BFF sets a `csrf-token` cookie (non-httpOnly, so JS can read it)
 *   2. On every mutating request (POST/PUT/PATCH/DELETE), the frontend reads the
 *      cookie and sends the value in the `X-CSRF-Token` header
 *   3. This middleware compares the cookie value to the header value
 *   4. If they don't match (or are missing), the request is rejected with 403
 *
 * Why double-submit instead of synchronizer token?
 *   - No server-side session storage needed (stateless)
 *   - Works with httpOnly auth cookies
 *   - The cookie is NOT a bearer token — it's only useful when paired with the header
 *
 * Exempt routes:
 *   - GET/HEAD/OPTIONS (read-only, no CSRF risk)
 *   - /api/v1/webhooks/* (verified via HMAC signature, not cookies)
 *   - /api/v1/sso/acs (SAML POST, verified via signature)
 *   - /api/v1/scim/* (bearer token auth, not cookies)
 *   - /api/v1/validate, /api/v1/licenses/activate, etc. (SDK endpoints, API-key auth)
 *   - /api/v1/auth/refresh (uses refresh token, not session)
 *   - /api/v1/passkey/* (WebAuthn, not cookie-based)
 *   - /api/oauth/* (device flow, not cookie-based)
 *   - /api/v1/sdk/telemetry (API-key auth)
 *   - /api/health (public)
 *   - /api/v1/cron (secret-protected)
 */

const EXEMPT_PATHS = [
  '/api/v1/webhooks/stripe',
  '/api/v1/webhooks/nowpayments',
  '/api/v1/webhooks/replay',
  '/api/v1/webhooks/simulate',
  '/api/v1/sso/acs',
  '/api/v1/sso/metadata',
  '/api/v1/scim/',
  '/api/v1/validate',
  '/api/v1/licenses/activate',
  '/api/v1/licenses/heartbeat',
  '/api/v1/licenses/deactivate',
  '/api/v1/licenses/commands/',
  '/api/v1/auth/refresh',
  '/api/v1/auth/signup',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/verify-email',
  '/api/v1/passkey/',
  '/api/oauth/',
  '/api/v1/sdk/telemetry',
  '/api/health',
  '/api/v1/cron',
  '/api/v1/privacy',
  '/api/v1/sdk/version',
  '/api/bff/auth/login',
];

function isExempt(pathname: string): boolean {
  return EXEMPT_PATHS.some((p) => pathname.startsWith(p));
}

export function middleware(request: NextRequest) {
  const { method, nextUrl } = request;
  const pathname = nextUrl.pathname;

  // Only check CSRF on mutating methods
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return NextResponse.next();
  }

  // Skip exempt routes
  if (isExempt(pathname)) {
    return NextResponse.next();
  }

  // ── Double-Submit Cookie verification ─────────────────────────────────
  const csrfCookie = request.cookies.get('csrf-token')?.value;
  const csrfHeader = request.headers.get('x-csrf-token');

  // Both must be present + match
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return NextResponse.json(
      {
        error: {
          code: 'CSRF_TOKEN_INVALID',
          message: 'CSRF token missing or mismatched',
          requestId: crypto.randomUUID(),
        },
      },
      { status: 403 },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Match all API routes except static assets
    '/api/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
