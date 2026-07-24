/**
 * Rate Limiter Factory — Redis (production) + Memory (dev fallback).
 * Open/Closed: new backends register without editing existing code.
 */

import { Factory, IFactoryProvider } from '../factory';

export interface RateLimitConfig { limit: number; windowMs: number }
export interface RateLimitResult { allowed: boolean; remaining: number; resetAt: number; retryAfter?: number }

export interface IRateLimiter extends IFactoryProvider {
  check(key: string, config: RateLimitConfig): Promise<RateLimitResult>;
}

class RedisRateLimiter implements IRateLimiter {
  readonly key = 'redis'; readonly name = 'Redis (distributed)'; readonly moduleKey = undefined;

  private client: any = null;
  private async getClient() {
    if (this.client) return this.client;
    try {
      const mod = 'io' + 'redis';
      const redis = await (Function('m', 'return import(m)')(mod));
      this.client = redis.createClient({ url: process.env.REDIS_URL });
      this.client.on('error', () => { this.client = null; });
      await this.client.connect();
      return this.client;
    } catch { return null; }
  }

  async check(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
    const client = await this.getClient();
    if (!client) return memoryFallback(key, config);

    const now = Date.now();
    const windowStart = Math.floor(now / config.windowMs) * config.windowMs;
    const redisKey = `rl:${key}:${windowStart}`;
    try {
      const count = await client.incr(redisKey);
      if (count === 1) await client.expire(redisKey, Math.ceil(config.windowMs / 1000));
      if (count > config.limit) return { allowed: false, remaining: 0, resetAt: windowStart + config.windowMs, retryAfter: Math.ceil((windowStart + config.windowMs - now) / 1000) };
      return { allowed: true, remaining: config.limit - count, resetAt: windowStart + config.windowMs };
    } catch { return memoryFallback(key, config); }
  }
}

class MemoryRateLimiter implements IRateLimiter {
  readonly key = 'memory'; readonly name = 'In-Memory (single-instance)'; readonly moduleKey = undefined;
  private store = new Map<string, { count: number; resetAt: number }>();

  async check(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
    return memoryFallback(key, config, this.store);
  }
}

// Shared in-memory fallback
const globalStore = new Map<string, { count: number; resetAt: number }>();
function memoryFallback(key: string, config: RateLimitConfig, store = globalStore): RateLimitResult {
  const now = Date.now();
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + config.windowMs });
    if (store.size > 10_000) { for (const k of Array.from(store.keys()).slice(0, 1000)) store.delete(k); }
    return { allowed: true, remaining: config.limit - 1, resetAt: now + config.windowMs };
  }
  if (existing.count >= config.limit) return { allowed: false, remaining: 0, resetAt: existing.resetAt, retryAfter: Math.ceil((existing.resetAt - now) / 1000) };
  existing.count++;
  return { allowed: true, remaining: config.limit - existing.count, resetAt: existing.resetAt };
}

export const rateLimiterFactory = new Factory<IRateLimiter>('rate-limiter')
  .register('redis', () => new RedisRateLimiter(), true)
  .register('memory', () => new MemoryRateLimiter());

export async function checkRateLimit(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
  const limiter = process.env.REDIS_URL
    ? await rateLimiterFactory.create('redis').catch(() => rateLimiterFactory.create('memory'))
    : await rateLimiterFactory.create('memory');
  return limiter.check(key, config);
}
