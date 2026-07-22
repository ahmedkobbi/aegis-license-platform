/**
 * Tamper detection — feeds the risk-scored `TamperSignal` table on the server.
 *
 * Per Section 8.12 of the master spec, these are SIGNALS, not verdicts.
 * Each one is a flag that contributes to the machine's risk score. The
 * escalation ladder (Flag → Warn → Lock → Wipe) is server-driven; the SDK
 * just reports what it observes.
 *
 * Signals the SDK reports:
 *   - signature_failure      — certificate doesn't verify against any known public key
 *   - integrity_mismatch     — SDK's own startup integrity hash doesn't match shipped
 *   - debugger_detected      — a known patching/injection tool attached at license-check time
 *   - clock_rollback         — system clock jumped backward past the last known-good timestamp
 *   - fingerprint_fanout     — one license activating from an implausible number of distinct fingerprints
 *
 * On the server side, signals are scored (0–100) and combined; high-confidence
 * combinations can trigger an automatic LOCK. WIPE_LICENSE requires explicit
 * admin action — never triggered directly by a heuristic with no human in the loop.
 */

export interface TamperSignal {
  signalType:
    | 'signature_failure'
    | 'integrity_mismatch'
    | 'debugger_detected'
    | 'clock_rollback'
    | 'fingerprint_fanout';
  riskScore: number; // 0-100 — the SDK's own suggestion; the server may re-score
  metadata?: Record<string, unknown>;
  observedAt: number; // Unix ms
}

/**
 * Check the SDK's own integrity. Compute a hash over the SDK's critical code
 * paths (compiled-in constant in production builds) and compare against the
 * expected value shipped with the package. A mismatch means the SDK has been
 * patched or hooked.
 *
 * This is intentionally a constant comparison — in production the expected
 * hash is compiled in and the actual hash is computed once at startup.
 */
export function checkIntegrity(
  expectedSdkHash: string,
  observedSdkHash: string,
): TamperSignal | null {
  if (expectedSdkHash !== observedSdkHash) {
    return {
      signalType: 'integrity_mismatch',
      riskScore: 92,
      metadata: { expected: expectedSdkHash.slice(0, 16), observed: observedSdkHash.slice(0, 16) },
      observedAt: Date.now(),
    };
  }
  return null;
}

/**
 * Detect an attached debugger at the point the license check runs.
 *
 * The detection itself is platform-specific — in Node this is best-effort
 * (the inspector API), in Electron/Tauri-native it's deeper (IsDebuggerPresent
 * on Windows, ptrace on Linux, sysctl on macOS). The SDK provides a hook for
 * the host app to plug in its own detection; if none is provided, the SDK
 * falls back to a Node-inspector check.
 *
 * IMPORTANT: false positives are real (AV software, legitimate VMs, sandboxes).
 * That's why this is a SIGNAL, not a verdict — the user gets a Warn (in-app
 * notice, app still works) before any heavier escalation.
 */
export function detectDebugger(customDetector?: () => boolean): TamperSignal | null {
  let detected = false;
  if (customDetector) {
    try {
      detected = customDetector();
    } catch {
      detected = false;
    }
  } else {
    // Best-effort Node-inspector check — host apps should override.
    try {
      // `inspector` is a Node built-in. Browser/Electron renderer builds will
      // throw on import, which we swallow.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const inspector = require('inspector') as { url?: () => string | undefined };
      detected = typeof inspector.url === 'function' && !!inspector.url();
    } catch {
      detected = false;
    }
  }
  if (detected) {
    return {
      signalType: 'debugger_detected',
      riskScore: 70,
      metadata: { process: 'inspector' },
      observedAt: Date.now(),
    };
  }
  return null;
}

/**
 * Detect clock rollback — the SDK stores the last known-good server timestamp
 * and rejects a system clock that jumps backward past it. This defeats
 * trial-reset-via-clock-rollback (a classic attack on trial policies).
 *
 * Returns a signal if the local clock is behind the last known-good server
 * timestamp by more than 60 seconds (allows for minor NTP skew).
 */
export function detectClockRollback(
  lastKnownGoodServerTimeMs: number,
  localNowMs: number = Date.now(),
): TamperSignal | null {
  const skewMs = lastKnownGoodServerTimeMs - localNowMs;
  if (skewMs > 60_000) {
    return {
      signalType: 'clock_rollback',
      riskScore: 45,
      metadata: { jumped_back_ms: skewMs, last_known_good: lastKnownGoodServerTimeMs },
      observedAt: localNowMs,
    };
  }
  return null;
}
