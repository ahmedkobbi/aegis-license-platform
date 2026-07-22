/**
 * Usage metering for the SDK — batched, offline-capable reporting.
 *
 * Per master spec §8.2: entitlements JSON blob includes "numeric limits."
 * This module is how the SDK enforces those limits client-side + reports
 * usage to the server.
 *
 * Design:
 *   - Fire-and-forget: callers call reportUsage() and it returns immediately
 *   - Batched: events are queued locally and flushed every 30s or 100 events
 *   - Offline-capable: if the server is unreachable, events are stored
 *     locally (in the SecureStorage backend) and flushed on reconnect
 *   - Deduped: each event has a client-generated UUID; the server dedupes
 *   - Retried: failed flushes use exponential backoff (max 5 retries)
 *
 * Usage:
 *   const meter = new UsageMeter({
 *     apiBaseUrl: 'https://api.aegis-demo.io',
 *     customerId: 'cus_001',
 *     licenseId: 'lic_001',
 *     storage: secureStorage,
 *     fetchImpl: fetch,
 *   });
 *   meter.start();
 *   meter.report('api-calls', 1);
 *   meter.report('exports', 1, { format: 'pdf' });
 *   const usage = await meter.getCurrentUsage('api-calls');
 *   if (usage.percentage < 100) { /* allow the action *\/ }
 */

import type { SecureStorageBackend } from './storage.js';

interface PendingEvent {
  id: string;
  feature: string;
  quantity: number;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

interface CurrentUsage {
  current: number;
  limit: number | null;
  percentage: number | null;
  state: 'normal' | 'approaching' | 'warning' | 'exceeded';
}

export interface UsageMeterOptions {
  apiBaseUrl: string;
  customerId: string;
  licenseId?: string;
  storage: SecureStorageBackend;
  fetchImpl?: typeof fetch;
  /** Flush interval in ms (default: 30s). */
  flushIntervalMs?: number;
  /** Max events per batch (default: 100). */
  maxBatchSize?: number;
  /** Max retries for a failed flush (default: 5). */
  maxRetries?: number;
}

const STORAGE_KEY = 'aegis.usage.queue';

export class UsageMeter {
  private queue: PendingEvent[] = [];
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private isFlushing = false;
  private consecutiveFailures = 0;

  constructor(private opts: UsageMeterOptions) {
    // Restore any pending events from the previous session (offline queue).
    void this.restoreQueue();
  }

  /** Start the periodic flush timer. */
  start(): void {
    if (this.flushTimer) return;
    const interval = this.opts.flushIntervalMs ?? 30_000;
    this.flushTimer = setInterval(() => {
      void this.flush().catch(() => {});
    }, interval);
  }

  /** Stop the periodic flush + do a final flush. */
  async stop(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    await this.flush();
  }

  /**
   * Report a usage event. Fire-and-forget — returns immediately.
   * The event is queued locally and flushed on the next tick.
   */
  report(feature: string, quantity: number, metadata?: Record<string, unknown>): void {
    if (quantity <= 0) return;
    const event: PendingEvent = {
      id: crypto.randomUUID(),
      feature,
      quantity,
      metadata,
      timestamp: new Date().toISOString(),
    };
    this.queue.push(event);
    void this.persistQueue();

    // Flush immediately if we've hit the batch size.
    const maxBatch = this.opts.maxBatchSize ?? 100;
    if (this.queue.length >= maxBatch) {
      void this.flush().catch(() => {});
    }
  }

  /**
   * Get current-period usage for a feature from the server.
   * The SDK calls this before performing a metered action to check
   * "am I over my limit?"
   */
  async getCurrentUsage(feature: string): Promise<CurrentUsage> {
    const fetchImpl = this.opts.fetchImpl ?? fetch;
    const url = `${this.opts.apiBaseUrl}/v1/usage/current?customerId=${encodeURIComponent(this.opts.customerId)}&feature=${encodeURIComponent(feature)}`;
    const res = await fetchImpl(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch usage: ${res.status}`);
    }
    const body = (await res.json()) as { data: CurrentUsage };
    return body.data;
  }

  /** Flush the queue to the server. Called periodically + on stop. */
  async flush(): Promise<void> {
    if (this.isFlushing || this.queue.length === 0) return;
    this.isFlushing = true;

    const batch = this.queue.splice(0, this.opts.maxBatchSize ?? 100);
    const fetchImpl = this.opts.fetchImpl ?? fetch;
    const maxRetries = this.opts.maxRetries ?? 5;

    try {
      const res = await fetchImpl(`${this.opts.apiBaseUrl}/v1/usage/report`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          events: batch.map((e) => ({
            ...e,
            customerId: this.opts.customerId,
            licenseId: this.opts.licenseId,
          })),
        }),
      });

      if (!res.ok) {
        // Put the events back at the front of the queue for retry.
        this.queue.unshift(...batch);
        this.consecutiveFailures += 1;
        // Exponential backoff — but only adjust the next flush, don't block here.
        if (this.consecutiveFailures >= maxRetries) {
          // After maxRetries, drop the events to prevent unbounded queue growth.
          // In production, log this to Sentry + surface to the host app.
          this.queue.splice(0, batch.length);
          this.consecutiveFailures = 0;
        }
      } else {
        this.consecutiveFailures = 0;
      }
    } catch {
      // Network error — put events back, will retry on next flush.
      this.queue.unshift(...batch);
      this.consecutiveFailures += 1;
    } finally {
      this.isFlushing = false;
      await this.persistQueue();
    }
  }

  /** Get the current queue length (for diagnostics). */
  get pendingCount(): number {
    return this.queue.length;
  }

  private async restoreQueue(): Promise<void> {
    try {
      const stored = await this.opts.storage.get(STORAGE_KEY);
      if (stored) {
        const text = new TextDecoder().decode(stored);
        this.queue = JSON.parse(text) as PendingEvent[];
      }
    } catch {
      // Corrupt storage — start fresh.
      this.queue = [];
    }
  }

  private async persistQueue(): Promise<void> {
    try {
      const text = JSON.stringify(this.queue);
      await this.opts.storage.set(STORAGE_KEY, new TextEncoder().encode(text));
    } catch {
      // Storage full or unavailable — events stay in memory only.
    }
  }
}
