/**
 * In-memory rate limiter + idempotency key store.
 *
 * Per master spec §10:
 *   - "Rate limiting (@nestjs/throttler + Valkey/Redis) — tight limits on
 *     auth endpoints (credential-stuffing defense), sane-but-capped limits
 *     on /validate and /heartbeat."
 *   - "Idempotency-Key support on every mutating endpoint."
 *
 * In production these live in Valkey/Redis so they're shared across API
 * instances. For this demo we use an in-memory Map — the contract is
 * identical, just swap the implementation.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

interface IdempotencyEntry {
  status: number;
  body: unknown;
  expiresAt: number;
}

const idempotencyStore = new Map<string, IdempotencyEntry>();

// Cleanup expired entries every 60s to prevent memory exhaustion.
// SECURITY: Bounded stores — if size exceeds MAX_ENTRIES, evict oldest.
const MAX_RATE_LIMIT_ENTRIES = 10_000;
const MAX_IDEMPOTENCY_ENTRIES = 5_000;

if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    // Clean expired idempotency entries.
    for (const [key, entry] of idempotencyStore) {
      if (entry.expiresAt <= now) idempotencyStore.delete(key);
    }
    // Clean expired rate-limit entries.
    for (const [key, entry] of rateLimitStore) {
      if (entry.resetAt <= now) rateLimitStore.delete(key);
    }
    // Bounded size — evict oldest if over limit (prevents memory exhaustion
    // from attacker flooding with unique IPs).
    if (rateLimitStore.size > MAX_RATE_LIMIT_ENTRIES) {
      const keysToDelete = Array.from(rateLimitStore.keys()).slice(0, rateLimitStore.size - MAX_RATE_LIMIT_ENTRIES);
      for (const k of keysToDelete) rateLimitStore.delete(k);
    }
    if (idempotencyStore.size > MAX_IDEMPOTENCY_ENTRIES) {
      const keysToDelete = Array.from(idempotencyStore.keys()).slice(0, idempotencyStore.size - MAX_IDEMPOTENCY_ENTRIES);
      for (const k of keysToDelete) idempotencyStore.delete(k);
    }
  }, 60_000).unref?.();
}

export interface RateLimitConfig {
  /** Maximum requests in the window. */
  limit: number;
  /** Window size in milliseconds. */
  windowMs: number;
}

export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  // Auth endpoints — tight (credential-stuffing defense).
  'POST:/v1/auth/login': { limit: 10, windowMs: 60_000 },
  'POST:/v1/auth/signup': { limit: 5, windowMs: 60_000 },
  'POST:/oauth/device/code': { limit: 20, windowMs: 60_000 },
  'POST:/oauth/device/token': { limit: 30, windowMs: 60_000 },

  // License endpoints — sane-but-capped (hot path).
  'POST:/v1/licenses/activate': { limit: 100, windowMs: 60_000 },
  'POST:/v1/licenses/heartbeat': { limit: 200, windowMs: 60_000 },
  'POST:/v1/licenses/deactivate': { limit: 50, windowMs: 60_000 },

  // General mutating endpoints.
  default_mutating: { limit: 60, windowMs: 60_000 },
  default_read: { limit: 300, windowMs: 60_000 },
};

/**
 * Check rate limit for a given key (usually IP + route).
 * Returns { allowed, remaining, resetAt }.
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): { allowed: boolean; remaining: number; resetAt: number; retryAfter?: number } {
  const now = Date.now();
  const existing = rateLimitStore.get(key);

  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + config.windowMs });
    return { allowed: true, remaining: config.limit - 1, resetAt: now + config.windowMs };
  }

  if (existing.count >= config.limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfter: Math.ceil((existing.resetAt - now) / 1000),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: config.limit - existing.count,
    resetAt: existing.resetAt,
  };
}

/**
 * Get a rate-limit config for a method+path, falling back to defaults.
 */
export function getRateLimitConfig(method: string, path: string): RateLimitConfig {
  const key = `${method}:${path}`;
  return (
    RATE_LIMITS[key] ??
    (method === 'GET' || method === 'HEAD' ? RATE_LIMITS.default_read! : RATE_LIMITS.default_mutating!)
  );
}

/**
 * Idempotency-Key store — per master spec §10:
 *   "Idempotency-Key support on every mutating endpoint."
 *
 * If a request carries an Idempotency-Key header that we've seen before
 * (and that hasn't expired), we return the cached response instead of
 * re-executing the request. This makes webhook retries and double-clicks
 * safe.
 */
export function getIdempotentResponse(key: string): IdempotencyEntry | null {
  const entry = idempotencyStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    idempotencyStore.delete(key);
    return null;
  }
  return entry;
}

export function storeIdempotentResponse(key: string, status: number, body: unknown, ttlMs = 86_400_000): void {
  idempotencyStore.set(key, { status, body, expiresAt: Date.now() + ttlMs });
}

/**
 * Extract client IP from a Next.js request — handles X-Forwarded-For
 * chains (take the first, which is the original client) and X-Real-IP.
 */
export function getClientIp(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const xri = headers.get('x-real-ip');
  if (xri) return xri;
  return '127.0.0.1';
}

/**
 * Extract user agent.
 */
export function getUserAgent(headers: Headers): string {
  return headers.get('user-agent') ?? 'unknown';
}
