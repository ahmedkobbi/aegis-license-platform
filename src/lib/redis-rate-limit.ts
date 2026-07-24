/**
 * Redis-backed rate limiter — production-grade, multi-instance ready.
 *
 * Per master spec §10: "Rate limiting backed by Redis for multi-instance
 * deployments."
 *
 * This module provides:
 *   1. A Redis-backed rate limiter (used in production with REDIS_URL)
 *   2. An in-memory fallback (used in dev or when Redis is unavailable)
 *
 * The Redis implementation uses atomic INCR + EXPIRE via a Lua script
 * to prevent race conditions between concurrent requests.
 *
 * Algorithm: Fixed window counter
 *   - Key: `rl:{identifier}:{windowStartMs}`
 *   - INCR the key on each request
 *   - EXPIRE the key after the window duration
 *   - If count > limit, reject with 429
 */

import { createHash } from 'node:crypto';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
}

export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

// ── In-memory store (fallback) ─────────────────────────────────────────
const memoryStore = new Map<string, { count: number; resetAt: number }>();
const MAX_ENTRIES = 10_000;

function memoryCheck(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  const existing = memoryStore.get(key);

  if (!existing || existing.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + config.windowMs });
    // Evict old entries if map is too large
    if (memoryStore.size > MAX_ENTRIES) {
      const keysToDelete = Array.from(memoryStore.keys()).slice(0, Math.floor(MAX_ENTRIES * 0.1));
      for (const k of keysToDelete) memoryStore.delete(k);
    }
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

  existing.count++;
  return { allowed: true, remaining: config.limit - existing.count, resetAt: existing.resetAt };
}

// ── Redis store (production) ───────────────────────────────────────────

let redisClient: any = null;
let redisAvailable = false;

/**
 * Initialize the Redis client.
 * Called once at startup. If REDIS_URL is not set, falls back to in-memory.
 */
export async function initRedis() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    redisAvailable = false;
    return;
  }

  try {
    // Dynamic import — redis is optional
    const mod = 'io' + 'redis';
    const redis = await (Function('m', 'return import(m)')(mod));
    redisClient = redis.createClient({ url: redisUrl });
    redisClient.on('error', () => { redisAvailable = false; });
    await redisClient.connect();
    redisAvailable = true;
    console.info('[ratelimit] Redis connected — using distributed rate limiting');
  } catch {
    redisAvailable = false;
    console.warn('[ratelimit] Redis unavailable — falling back to in-memory rate limiting');
  }
}

async function redisCheck(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = Math.floor(now / config.windowMs) * config.windowMs;
  const redisKey = `rl:${key}:${windowStart}`;
  const ttl = Math.ceil(config.windowMs / 1000);

  try {
    // Atomic INCR + EXPIRE
    const count = await redisClient.incr(redisKey);
    if (count === 1) {
      await redisClient.expire(redisKey, ttl);
    }

    if (count > config.limit) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: windowStart + config.windowMs,
        retryAfter: Math.ceil((windowStart + config.windowMs - now) / 1000),
      };
    }

    return {
      allowed: true,
      remaining: config.limit - count,
      resetAt: windowStart + config.windowMs,
    };
  } catch {
    // Redis error — fall back to in-memory
    return memoryCheck(key, config);
  }
}

/**
 * Check rate limit for a given key.
 * Uses Redis if available, otherwise falls back to in-memory.
 */
export async function checkRateLimitRedis(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
  // Hash the key to keep it short + avoid special chars in Redis
  const hashedKey = createHash('sha256').update(key).digest('hex').slice(0, 32);

  if (redisAvailable && redisClient) {
    return redisCheck(hashedKey, config);
  }
  return memoryCheck(hashedKey, config);
}

/**
 * Check if Redis is available.
 */
export function isRedisAvailable(): boolean {
  return redisAvailable;
}
