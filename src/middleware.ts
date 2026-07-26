import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { inspectRequest } from './lib/waf';
import { validateRequest } from './lib/request-validator';

/**
 * Middleware — WAF + CSRF + Request Validation.
 *
 * Runs on EVERY request before the route handler:
 *   1. WAF: SQLi/XSS/path traversal/command injection detection
 *   2. Request validation: size limits, content-type, origin, methods
 *   3. CSRF: double-submit cookie on mutating routes
 *
 * If any check fails, the request is blocked with an appropriate error.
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
  '/api/bff/auth/refresh',
  '/api/bff/auth/logout',
  '/api/v1/auth/refresh',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/signup',
  '/api/v1/openapi',
];

function isExempt(pathname: string): boolean {
  return EXEMPT_PATHS.some((p) => pathname.startsWith(p));
}

export async function middleware(request: NextRequest) {
  const { method, nextUrl, headers } = request;
  const pathname = nextUrl.pathname;

  // ── 1. WAF: Inspect for threats ──────────────────────────────────────
  const clientIp = headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const userAgent = headers.get('user-agent') ?? '';

  // Build headers object for WAF
  const headersObj: Record<string, string> = {};
  headers.forEach((value, key) => { headersObj[key] = value; });

  // Get body for inspection (only on POST/PUT/PATCH, capped at 1MB)
  let bodyForInspection = '';
  if (method !== 'GET' && method !== 'HEAD') {
    // Note: we can't read the body in middleware (it's a stream)
    // The WAF checks URL + headers for threats. Body-level threats
    // are caught by Zod validation in the route handlers.
  }

  const wafResult = inspectRequest(method, nextUrl.toString(), headersObj, bodyForInspection, clientIp);

  if (wafResult.blocked) {
    return NextResponse.json(
      {
        error: {
          code: 'REQUEST_BLOCKED',
          message: 'Request blocked by security policy',
          details: { reason: wafResult.reason, category: wafResult.category },
          requestId: crypto.randomUUID(),
        },
      },
      { status: wafResult.statusCode },
    );
  }

  // ── 2. Request validation ────────────────────────────────────────────
  const contentLength = parseInt(headers.get('content-length') ?? '0', 10);
  const validation = validateRequest(method, pathname, headersObj, contentLength);

  if (!validation.valid) {
    return NextResponse.json(
      {
        error: {
          code: 'REQUEST_REJECTED',
          message: validation.reason,
          requestId: crypto.randomUUID(),
        },
      },
      { status: validation.statusCode },
    );
  }

  // ── 3. CSRF: Double-submit cookie (mutating routes only) ─────────────
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    if (!isExempt(pathname)) {
      const csrfCookie = request.cookies.get('csrf-token')?.value;
      const csrfHeader = headers.get('x-csrf-token');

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
    }
  }

  // ── 4. Inject request ID for tracing + record metrics ────────────────
  const response = NextResponse.next();
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID();
  response.headers.set('x-request-id', requestId);

  // Record HTTP metrics (non-blocking — fire-and-forget).
  // We can't measure duration here (middleware doesn't see the response),
  // but we can count requests. Duration is measured by the route handlers
  // or by the observability layer wrapping them.
  try {
    const { metrics } = await import('@/lib/metrics');
    metrics.increment('aegis_http_requests_total', {
      method,
      path: pathname.split('/').slice(0, 3).join('/') || '/', // group by /api/v1/<resource>
    });
  } catch { /* metrics are non-critical */ }

  return response;
}

export const config = {
  matcher: [
    '/api/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
