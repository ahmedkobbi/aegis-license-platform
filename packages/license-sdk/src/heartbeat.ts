/**
 * Heartbeat scheduler — the background loop that keeps the offline certificate
 * fresh and catches revocations / plan changes / remote commands.
 *
 * Per Section 9.2 of the master spec:
 *   - Every `heartbeatHours` (from the policy), the SDK POSTs to /v1/licenses/heartbeat
 *     with the cached certificate + fingerprint.
 *   - On success, the server returns a refreshed certificate (new exp, new nonce).
 *   - On failure (network unreachable), the SDK keeps using the last valid
 *     certificate until `expiresAt + gracePeriodDays`, then soft-locks:
 *       warn → restrict advanced features → hard-lock
 *     (never an abrupt crash).
 *   - A revoked/suspended license is reflected on the next heartbeat.
 *   - Remote commands (LOCK / WIPE_LICENSE) arrive either pushed over the
 *     realtime channel or attached to the next heartbeat response.
 */

import type { AegisClient } from './client.js';

export interface HeartbeatState {
  /** Whether the loop is currently running. */
  running: boolean;
  /** Last successful heartbeat timestamp (Unix ms), or null if never. */
  lastSuccess: number | null;
  /** Last failure timestamp (Unix ms), or null if never. */
  lastFailure: number | null;
  /** Current consecutive failure count — drives grace-window escalation. */
  consecutiveFailures: number;
  /** Last error message (for diagnostics). */
  lastError: string | null;
  /** Current grace-window state. */
  graceState: 'within' | 'warned' | 'restricted' | 'hard_locked';
  /** Unix ms when the grace window expires. */
  graceExpiresAt: number | null;
}

export class HeartbeatScheduler {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private state: HeartbeatState = {
    running: false,
    lastSuccess: null,
    lastFailure: null,
    consecutiveFailures: 0,
    lastError: null,
    graceState: 'within',
    graceExpiresAt: null,
  };
  private listeners = new Set<(s: HeartbeatState) => void>();

  constructor(
    private client: AegisClient,
    private options: {
      heartbeatIntervalMs: number;
      gracePeriodMs: number;
      onStateChange?: (s: HeartbeatState) => void;
      onCommand?: (cmd: unknown) => void;
    }
  ) {}

  start(): void {
    if (this.state.running) return;
    this.state.running = true;
    this.emit();
    this.scheduleNext(0);
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.state.running = false;
    this.emit();
  }

  getState(): HeartbeatState {
    return { ...this.state };
  }

  subscribe(listener: (s: HeartbeatState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private scheduleNext(delayMs: number): void {
    if (!this.state.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.tick().catch(() => {}), Math.max(1000, delayMs));
  }

  private async tick(): Promise<void> {
    if (!this.state.running) return;
    try {
      const result = await this.client.heartbeat();
      this.state.lastSuccess = Date.now();
      this.state.consecutiveFailures = 0;
      this.state.lastError = null;
      this.state.graceState = 'within';
      this.state.graceExpiresAt = null;
      // If the server attached a remote command, surface it.
      if (result.pendingCommand) {
        this.options.onCommand?.(result.pendingCommand);
      }
      this.emit();
      this.scheduleNext(this.options.heartbeatIntervalMs);
    } catch (e) {
      this.state.lastFailure = Date.now();
      this.state.consecutiveFailures += 1;
      this.state.lastError = e instanceof Error ? e.message : String(e);
      // Enter grace window — server is unreachable but the cached cert may still be valid.
      if (!this.state.graceExpiresAt) {
        this.state.graceExpiresAt = Date.now() + this.options.gracePeriodMs;
      }
      // Escalate within the grace window.
      const remaining = (this.state.graceExpiresAt ?? Date.now()) - Date.now();
      const total = this.options.gracePeriodMs;
      const ratio = total > 0 ? remaining / total : 0;
      if (ratio > 0.5) this.state.graceState = 'within';
      else if (ratio > 0.25) this.state.graceState = 'warned';
      else if (ratio > 0) this.state.graceState = 'restricted';
      else this.state.graceState = 'hard_locked';
      this.emit();
      // Exponential backoff capped at 5× the normal interval.
      const backoff = Math.min(
        this.options.heartbeatIntervalMs * 5,
        this.options.heartbeatIntervalMs * Math.pow(1.5, this.state.consecutiveFailures),
      );
      this.scheduleNext(backoff);
    }
  }

  private emit(): void {
    this.options.onStateChange?.(this.state);
    for (const l of this.listeners) l(this.state);
  }
}
