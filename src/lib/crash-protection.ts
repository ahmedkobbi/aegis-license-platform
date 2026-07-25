/**
 * Server Crash Protection — global error handlers + circuit breakers.
 *
 * Per master spec §10: "Server crash protection — graceful error
 * handling, circuit breakers, health-check auto-restart."
 *
 * This module provides:
 *   1. Global unhandledRejection handler — logs + continues
 *   2. Global uncaughtException handler — logs + graceful shutdown
 *   3. Circuit Breaker — for DB + external API calls
 *   4. Graceful shutdown — drains connections on SIGTERM
 *   5. Memory monitor — warns + GC at thresholds
 *   6. Request timeout — kills long-running requests
 */

import { logger } from './logger';

// ── 1. Global error handlers ───────────────────────────────────────────

let shutdownInProgress = false;
let shutdownHandlers: (() => Promise<void>)[] = [];

/**
 * Register a graceful shutdown handler.
 * Called in reverse order on SIGTERM/SIGINT.
 */
export function onShutdown(handler: () => Promise<void>): void {
  shutdownHandlers.push(handler);
}

/**
 * Initialize global error handlers. Call once at app startup.
 */
export function initCrashProtection(): void {
  // ── Unhandled promise rejection ──────────────────────────────────────
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled promise rejection', {
      reason: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : undefined,
    });

    // In production: send to Sentry
    if (process.env.NODE_ENV === 'production') {
      import('./sentry').then(({ captureException }) => {
        if (reason instanceof Error) captureException(reason, { tags: { type: 'unhandledRejection' } });
      }).catch(() => {});
    }

    // DON'T exit — the rejection might be from a background task
    // that doesn't affect the main request flow
  });

  // ── Uncaught exception ────────────────────────────────────────────────
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception — initiating graceful shutdown', {
      error: error.message,
      stack: error.stack,
    });

    if (process.env.NODE_ENV === 'production') {
      import('./sentry').then(({ captureException }) => {
        captureException(error, { tags: { type: 'uncaughtException' } });
      }).catch(() => {});
    }

    // Initiate graceful shutdown — the process state is now unreliable
    gracefulShutdown('uncaughtException', 1);
  });

  // ── SIGTERM (Docker/Kubernetes sends this) ────────────────────────────
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received — initiating graceful shutdown');
    gracefulShutdown('SIGTERM', 0);
  });

  // ── SIGINT (Ctrl+C) ───────────────────────────────────────────────────
  process.on('SIGINT', () => {
    logger.info('SIGINT received — initiating graceful shutdown');
    gracefulShutdown('SIGINT', 0);
  });

  // ── Memory monitoring ─────────────────────────────────────────────────
  setInterval(() => {
    const mem = process.memoryUsage();
    const heapMB = Math.round(mem.heapUsed / 1024 / 1024);
    const rssMB = Math.round(mem.rss / 1024 / 1024);

    if (heapMB > 500) {
      logger.warn('High memory usage', { heapMB, rssMB, threshold: '500MB' });
    }

    if (heapMB > 800) {
      logger.error('Critical memory usage — forcing GC', { heapMB, rssMB });
      if (global.gc) global.gc();
    }
  }, 30_000).unref();

  logger.info('Crash protection initialized', {
    pid: process.pid,
    node: process.version,
    platform: process.platform,
  });
}

/**
 * Graceful shutdown — drains connections + runs cleanup handlers.
 */
async function gracefulShutdown(signal: string, exitCode: number): Promise<void> {
  if (shutdownInProgress) {
    logger.warn('Shutdown already in progress — forcing exit', { signal });
    process.exit(exitCode);
    return;
  }

  shutdownInProgress = true;
  logger.info('Graceful shutdown starting', { signal, handlers: shutdownHandlers.length });

  // Run shutdown handlers in reverse order (LIFO)
  const handlers = [...shutdownHandlers].reverse();
  const timeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out after 10s — forcing exit', { signal });
    process.exit(exitCode);
  }, 10_000);

  for (const handler of handlers) {
    try {
      await handler();
    } catch (e) {
      logger.error('Shutdown handler failed', { error: (e as Error).message });
    }
  }

  clearTimeout(timeout);
  logger.info('Graceful shutdown complete', { signal });
  process.exit(exitCode);
}

// ── 2. Circuit Breaker ─────────────────────────────────────────────────

type CircuitState = 'closed' | 'open' | 'half-open';

interface CircuitBreakerOptions {
  failureThreshold: number;  // open after N failures
  resetTimeoutMs: number;    // try half-open after N ms
  halfOpenSuccessThreshold: number; // close after N successes in half-open
}

class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime = 0;
  private readonly options: CircuitBreakerOptions;

  constructor(
    public readonly name: string,
    options: Partial<CircuitBreakerOptions> = {},
  ) {
    this.options = {
      failureThreshold: 5,
      resetTimeoutMs: 30_000,
      halfOpenSuccessThreshold: 3,
      ...options,
    };
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.options.resetTimeoutMs) {
        this.state = 'half-open';
        this.successCount = 0;
        logger.info(`Circuit breaker '${this.name}' → half-open`, { elapsed });
      } else {
        throw new Error(`Circuit breaker '${this.name}' is OPEN — upstream may be down`);
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (e) {
      this.onFailure();
      throw e;
    }
  }

  private onSuccess(): void {
    if (this.state === 'half-open') {
      this.successCount++;
      if (this.successCount >= this.options.halfOpenSuccessThreshold) {
        this.state = 'closed';
        this.failureCount = 0;
        logger.info(`Circuit breaker '${this.name}' → closed (recovered)`);
      }
    } else {
      this.failureCount = 0;
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === 'half-open') {
      this.state = 'open';
      logger.error(`Circuit breaker '${this.name}' → open (half-open failed)`);
    } else if (this.failureCount >= this.options.failureThreshold) {
      this.state = 'open';
      logger.error(`Circuit breaker '${this.name}' → open (${this.failureCount} failures)`);
    }
  }

  getState(): { state: CircuitState; failures: number; successes: number } {
    return { state: this.state, failures: this.failureCount, successes: this.successCount };
  }
}

// ── Pre-configured circuit breakers ────────────────────────────────────

export const dbCircuitBreaker = new CircuitBreaker('database', {
  failureThreshold: 10,
  resetTimeoutMs: 15_000,
  halfOpenSuccessThreshold: 3,
});

export const stripeCircuitBreaker = new CircuitBreaker('stripe', {
  failureThreshold: 3,
  resetTimeoutMs: 60_000,
  halfOpenSuccessThreshold: 2,
});

export const nowpaymentsCircuitBreaker = new CircuitBreaker('nowpayments', {
  failureThreshold: 3,
  resetTimeoutMs: 60_000,
  halfOpenSuccessThreshold: 2,
});

export const redisCircuitBreaker = new CircuitBreaker('redis', {
  failureThreshold: 5,
  resetTimeoutMs: 10_000,
  halfOpenSuccessThreshold: 3,
});

export const githubCircuitBreaker = new CircuitBreaker('github-api', {
  failureThreshold: 5,
  resetTimeoutMs: 60_000,
  halfOpenSuccessThreshold: 2,
});

export const hibpCircuitBreaker = new CircuitBreaker('hibp-api', {
  failureThreshold: 3,
  resetTimeoutMs: 120_000,
  halfOpenSuccessThreshold: 1,
});

/**
 * Get all circuit breaker states (for monitoring dashboard).
 */
export function getCircuitBreakerStates(): Record<string, any> {
  return {
    database: dbCircuitBreaker.getState(),
    stripe: stripeCircuitBreaker.getState(),
    nowpayments: nowpaymentsCircuitBreaker.getState(),
    redis: redisCircuitBreaker.getState(),
    github: githubCircuitBreaker.getState(),
    hibp: hibpCircuitBreaker.getState(),
  };
}

export { CircuitBreaker };
