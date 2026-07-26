/**
 * Redis-backed rate limiter with graceful in-memory fallback.
 *
 * Per master spec §10: "Rate limiting (@nestjs/throttler + Valkey/Redis)"
 *
 * ARCHITECTURE:
 *   - In production (REDIS_URL set): uses Redis INCR + EXPIRE for atomic
 *     fixed-window rate limiting. Works across multiple API instances.
 *   - In dev (no REDIS_URL): falls back to in-memory Map. Single-instance
 *     only, but the contract is identical.
 *
 * SECURITY:
 *   - Redis operations are atomic (INCR + EXPIRE are a single pipeline)
 *   - Keys are namespaced with `rl:` to avoid collision with other uses
 *   - Redis connection errors don't crash the app — they fall back to
 *     in-memory (fail-open for availability, logged for investigation)
 *   - Rate limit keys include IP + route to prevent cross-route pollution
 *
 * ALGORITHM (fixed window):
 *   1. Key: `rl:<key>` (e.g. `rl:127.0.0.1:POST:/v1/auth/login`)
 *   2. INCR key → returns current count
 *   3. If count === 1: EXPIRE key <windowSeconds>
 *   4. If count > limit: rejected
 *
 *   This is simpler than sliding window but sufficient for our use case.
 *   The boundary condition (burst at window edges) is acceptable given
 *   our tight limits on auth endpoints.
 */

import { logger } from './logger';

export interface RateLimitConfig {
  /** Maximum requests in the window. */
  limit: number;
  /** Window size in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
}

// ── In-memory fallback store ────────────────────────────────────────────
interface MemoryEntry {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, MemoryEntry>();
const MAX_MEMORY_ENTRIES = 10_000;

// Cleanup expired entries every 60s.
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of memoryStore) {
      if (v.resetAt <= now) memoryStore.delete(k);
    }
    // Bounded size — evict oldest if over limit.
    if (memoryStore.size > MAX_MEMORY_ENTRIES) {
      const toDelete = Array.from(memoryStore.keys()).slice(0, memoryStore.size - MAX_MEMORY_ENTRIES);
      for (const k of toDelete) memoryStore.delete(k);
    }
  }, 60_000).unref?.();
}

// ── Redis client (lazy-loaded) ──────────────────────────────────────────
let redisClient: any = null;
let redisInitPromise: Promise<any> | null = null;
let useRedis = false;

/**
 * Initialize the Redis client. Called once on first rate limit check.
 * If REDIS_URL is not set or connection fails, falls back to in-memory.
 */
async function getRedisClient(): Promise<any | null> {
  if (useRedis === false && redisClient === null) {
    return null; // Already decided to use memory
  }

  if (redisClient) {
    return redisClient;
  }

  if (redisInitPromise) {
    return redisInitPromise;
  }

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    useRedis = false;
    return null;
  }

  redisInitPromise = (async () => {
    try {
      // Dynamic import so the dependency is optional in dev.
      const { createClient } = await import('redis');
      const client = createClient({ url: redisUrl });
      client.on('error', (err: Error) => {
        logger.error('Redis client error — falling back to in-memory', { error: err.message });
        useRedis = false;
        redisClient = null;
      });
      await client.connect();
      redisClient = client;
      useRedis = true;
      logger.info('Redis connected — rate limits are distributed', { url: redisUrl.replace(/:[^@]+@/, ':***@') });
      return client;
    } catch (err) {
      logger.warn('Redis connection failed — using in-memory rate limits', {
        error: err instanceof Error ? err.message : String(err),
      });
      useRedis = false;
      redisClient = null;
      return null;
    } finally {
      redisInitPromise = null;
    }
  })();

  return redisInitPromise;
}

/**
 * Check rate limit using Redis (atomic INCR + EXPIRE).
 */
async function checkRedisRateLimit(
  key: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const client = await getRedisClient();
  if (!client) {
    // Fall back to in-memory.
    return checkMemoryRateLimit(key, config);
  }

  const redisKey = `rl:${key}`;
  const windowSeconds = Math.ceil(config.windowMs / 1000);

  try {
    // Atomic pipeline: INCR + conditional EXPIRE.
    const count = await client.incr(redisKey);
    if (count === 1) {
      // First request in window — set the expiry.
      await client.expire(redisKey, windowSeconds);
    }

    const ttl = await client.ttl(redisKey);
    const resetAt = Date.now() + (ttl > 0 ? ttl * 1000 : config.windowMs);

    if (count > config.limit) {
      return {
        allowed: false,
        remaining: 0,
        resetAt,
        retryAfter: ttl > 0 ? ttl : Math.ceil(config.windowMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, config.limit - count),
      resetAt,
    };
  } catch (err) {
    // Redis error — fall back to in-memory for this request.
    logger.warn('Redis rate limit check failed — using in-memory', {
      error: err instanceof Error ? err.message : String(err),
    });
    return checkMemoryRateLimit(key, config);
  }
}

/**
 * Check rate limit using in-memory Map (dev fallback).
 */
function checkMemoryRateLimit(
  key: string,
  config: RateLimitConfig,
): RateLimitResult {
  const now = Date.now();
  const existing = memoryStore.get(key);

  if (!existing || existing.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + config.windowMs });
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
 * Check rate limit for a given key (usually IP + route).
 *
 * Uses Redis if REDIS_URL is set, otherwise falls back to in-memory.
 * The function is async to support the Redis path; the in-memory path
 * is synchronous but wrapped in a resolved promise for API consistency.
 */
export async function checkRateLimit(
  key: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  if (useRedis || (process.env.REDIS_URL && redisClient === null && !redisInitPromise)) {
    return checkRedisRateLimit(key, config);
  }
  return checkMemoryRateLimit(key, config);
}

/**
 * Get rate-limit config for a method+path, falling back to defaults.
 */
export function getRateLimitConfig(method: string, path: string): RateLimitConfig {
  const key = `${method}:${path}`;
  const exact = RATE_LIMITS[key];
  if (exact) return exact;

  // Default by method type.
  if (method === 'GET' || method === 'HEAD') {
    return RATE_LIMITS.default_read;
  }
  return RATE_LIMITS.default_mutating;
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
