/**
 * API middleware utilities — idempotency, IP extraction, user-agent parsing.
 *
 * Rate limiting is implemented in ./rate-limiter.ts (Redis-backed with
 * in-memory fallback). This file re-exports it for backward compatibility.
 *
 * Per master spec §10:
 *   - "Rate limiting (@nestjs/throttler + Valkey/Redis) — tight limits on
 *     auth endpoints (credential-stuffing defense), sane-but-capped limits
 *     on /validate and /heartbeat."
 *   - "Idempotency-Key support on every mutating endpoint."
 */

import { checkRateLimit, getRateLimitConfig, RATE_LIMITS, type RateLimitConfig } from './rate-limiter';

// Re-export rate limiting for consumers that import from api-middleware
export { checkRateLimit, getRateLimitConfig, RATE_LIMITS };
export type { RateLimitConfig };

// ── Idempotency key store (in-memory for dev, Redis in prod) ────────────

interface IdempotencyEntry {
  status: number;
  body: unknown;
  expiresAt: number;
}

const idempotencyStore = new Map<string, IdempotencyEntry>();
const MAX_IDEMPOTENCY_ENTRIES = 5_000;

// Cleanup expired entries every 60s to prevent memory exhaustion.
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of idempotencyStore) {
      if (entry.expiresAt <= now) idempotencyStore.delete(key);
    }
    // Bounded size — evict oldest if over limit.
    if (idempotencyStore.size > MAX_IDEMPOTENCY_ENTRIES) {
      const keysToDelete = Array.from(idempotencyStore.keys()).slice(0, idempotencyStore.size - MAX_IDEMPOTENCY_ENTRIES);
      for (const k of keysToDelete) idempotencyStore.delete(k);
    }
  }, 60_000).unref?.();
}

/**
 * Get a stored idempotent response (for replay).
 */
export function getIdempotentResponse(key: string): IdempotencyEntry | null {
  const entry = idempotencyStore.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    if (entry) idempotencyStore.delete(key);
    return null;
  }
  return entry;
}

/**
 * Store an idempotent response for replay.
 */
export function storeIdempotentResponse(key: string, status: number, body: unknown, ttlMs = 86_400_000): void {
  idempotencyStore.set(key, { status, body, expiresAt: Date.now() + ttlMs });
}

/**
 * Extract client IP from request headers.
 * Handles X-Forwarded-For, X-Real-IP, and falls back to socket address.
 */
export function getClientIp(headers: Headers): string {
  // X-Forwarded-For: client, proxy1, proxy2 — take the first (client)
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const ips = xff.split(',').map((s) => s.trim());
    if (ips[0]) return ips[0];
  }

  // X-Real-IP: set by nginx, Fly.io, etc.
  const xri = headers.get('x-real-ip');
  if (xri) return xri.trim();

  // CF-Connecting-IP: set by Cloudflare
  const cfip = headers.get('cf-connecting-ip');
  if (cfip) return cfip.trim();

  // Fallback — in Next.js the socket address isn't directly available
  // from Headers. The middleware layer handles this.
  return '0.0.0.0';
}

/**
 * Extract User-Agent from request headers.
 */
export function getUserAgent(headers: Headers): string {
  return headers.get('user-agent') ?? 'unknown';
}
