import { NextResponse } from 'next/server';

/**
 * Typed API response helpers — every API route returns one of these shapes.
 * Per master spec §10: "Generic error responses in production — never leak
 * stack traces, SQL, or internal paths to a client."
 */

export interface ApiSuccess<T> {
  data: T;
  meta?: {
    page?: number;
    pageSize?: number;
    total?: number;
    requestId?: string;
  };
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

const ERROR_CODE_HTTP_STATUS: Record<string, number> = {
  // Auth
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  INVALID_CREDENTIALS: 401,
  TOKEN_EXPIRED: 401,
  TOKEN_REVOKED: 401,
  AAL2_REQUIRED: 403,

  // Resource state
  NOT_FOUND: 404,
  CONFLICT: 409,
  LICENSE_REVOKED: 403,
  LICENSE_SUSPENDED: 403,
  LICENSE_EXPIRED: 403,
  LICENSE_BANNED: 403,
  MAX_ACTIVATIONS_REACHED: 409,

  // Validation
  VALIDATION_ERROR: 422,
  INVALID_FINGERPRINT: 422,
  INVALID_IDEMPOTENCY_KEY: 422,

  // Rate limiting
  RATE_LIMITED: 429,

  // Server
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

/**
 * Security headers applied to every API response.
 * Per §10: "helmet middleware, strict CSP, explicit CORS allow-list."
 *
 * SECURITY:
 *   - X-Content-Type-Options: nosniff — prevents MIME-type confusion
 *   - X-Frame-Options: DENY — clickjacking defense
 *   - Referrer-Policy: strict-origin-when-cross-origin — limit referrer leakage
 *   - Permissions-Policy — lock down powerful APIs
 *   - HSTS — only set on HTTPS (sending on HTTP is ignored + can be a downgrade vector)
 *   - Cache-Control: no-store — API responses are never cached
 *
 * NOTE: X-XSS-Protection is intentionally NOT set — it's deprecated (OWASP 2023)
 * and can introduce vulnerabilities in old browsers. Use CSP instead.
 *
 * CSP is set in next.config.ts for HTML pages; API responses don't need it.
 */
const STATIC_SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(STATIC_SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  // HSTS only on HTTPS — sending it on HTTP is ignored by browsers and
  // can be stripped by MITM to enable downgrade attacks.
  const url = response.url ?? '';
  if (url.startsWith('https://') || process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  return response;
}

export function apiSuccess<T>(
  data: T,
  meta?: ApiSuccess<T>['meta'],
  status = 200
): NextResponse<ApiSuccess<T>> {
  return applySecurityHeaders(NextResponse.json({ data, meta }, { status }));
}

export function apiError(
  code: keyof typeof ERROR_CODE_HTTP_STATUS | string,
  message: string,
  opts?: {
    details?: Record<string, unknown>;
    requestId?: string;
    status?: number;
  }
): NextResponse<ApiError> {
  const status = opts?.status ?? ERROR_CODE_HTTP_STATUS[code] ?? 500;
  return applySecurityHeaders(NextResponse.json(
    {
      error: {
        code,
        message,
        details: opts?.details,
        requestId: opts?.requestId ?? 'unknown',
      },
    },
    { status }
  ));
}

export function apiValidationError(
  issues: { path: string; message: string }[],
  requestId?: string
): NextResponse<ApiError> {
  return apiError('VALIDATION_ERROR', 'Request validation failed', {
    details: { issues },
    requestId,
  });
}

export function rateLimitResponse(retryAfter: number, requestId?: string): NextResponse<ApiError> {
  const res = apiError('RATE_LIMITED', 'Too many requests', {
    requestId,
    details: { retryAfter },
  });
  res.headers.set('Retry-After', String(retryAfter));
  res.headers.set('X-RateLimit-Limit', '0');
  res.headers.set('X-RateLimit-Remaining', '0');
  return res;
}

/**
 * Generate a request ID for correlation across logs + client responses.
 * Uses crypto.randomUUID() (available in Node 19+ and all modern browsers).
 */
export function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
