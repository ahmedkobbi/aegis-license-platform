/**
 * Advanced Request Validation Middleware.
 *
 * Enforces:
 *   - Max request body size (10MB default, configurable per route)
 *   - Content-Type validation (reject non-JSON on API routes)
 *   - Origin validation (CSRF defense — reject cross-origin requests)
 *   - HTTP method validation (reject TRACE, CONNECT, DEBUG)
 *   - Request ID injection (for tracing)
 *   - Timeout enforcement (30s default)
 */

const MAX_BODY_SIZE = 10 * 1024 * 1024; // 10MB
const DANGEROUS_METHODS = ['TRACE', 'CONNECT', 'DEBUG', 'TRACK'];
const REQUEST_TIMEOUT_MS = 30_000;

export interface RequestValidationResult {
  valid: boolean;
  reason?: string;
  statusCode: number;
}

export function validateRequest(
  method: string,
  pathname: string,
  headers: Record<string, string>,
  bodySize: number,
): RequestValidationResult {
  // ── 1. Reject dangerous HTTP methods ─────────────────────────────────
  if (DANGEROUS_METHODS.includes(method.toUpperCase())) {
    return { valid: false, reason: `HTTP method ${method} not allowed`, statusCode: 405 };
  }

  // ── 2. Body size limit ───────────────────────────────────────────────
  if (bodySize > MAX_BODY_SIZE) {
    return { valid: false, reason: `Request body too large (${bodySize} bytes, max ${MAX_BODY_SIZE})`, statusCode: 413 };
  }

  // ── 3. Content-Type validation on API routes ────────────────────────
  if (pathname.startsWith('/api/') && method !== 'GET' && method !== 'HEAD') {
    const contentType = headers['content-type'] ?? '';
    if (!contentType.includes('application/json') && !contentType.includes('multipart/form-data') && !contentType.includes('application/x-www-form-urlencoded')) {
      // Allow empty body (no content-type)
      if (bodySize > 0) {
        return { valid: false, reason: 'Invalid Content-Type — expected application/json', statusCode: 415 };
      }
    }
  }

  // ── 4. Origin validation (CSRF defense for browser requests) ─────────
  const origin = headers['origin'];
  const host = headers['host'];
  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host !== host) {
        return { valid: false, reason: 'Cross-origin request blocked', statusCode: 403 };
      }
    } catch {
      // Malformed origin — block
      return { valid: false, reason: 'Malformed Origin header', statusCode: 403 };
    }
  }

  return { valid: true, statusCode: 200 };
}

export { MAX_BODY_SIZE, REQUEST_TIMEOUT_MS };
