/**
 * Typed error hierarchy for the Aegis SDK. Every error carries a stable
 * machine-readable `code` so callers can build UI around them without
 * pattern-matching on (translated) message strings.
 */

export type AegisErrorCode =
  | 'NETWORK_UNREACHABLE'
  | 'CERTIFICATE_INVALID_SIGNATURE'
  | 'CERTIFICATE_EXPIRED'
  | 'CERTIFICATE_FINGERPRINT_MISMATCH'
  | 'LICENSE_REVOKED'
  | 'LICENSE_SUSPENDED'
  | 'LICENSE_EXPIRED'
  | 'LICENSE_BANNED'
  | 'MAX_ACTIVATIONS_REACHED'
  | 'CLOCK_ROLLBACK_DETECTED'
  | 'TAMPER_DETECTED'
  | 'TAMPER_INTEGRITY_MISMATCH'
  | 'DEVICE_AUTH_EXPIRED'
  | 'DEVICE_AUTH_SLOW_DOWN'
  | 'DEVICE_AUTH_DENIED'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'COMMAND_WIPE_EXECUTED'
  | 'UNKNOWN';

export class AegisError extends Error {
  readonly code: AegisErrorCode;
  readonly statusCode?: number;
  readonly retryAfter?: number;

  constructor(code: AegisErrorCode, message: string, opts?: { statusCode?: number; retryAfter?: number; cause?: unknown }) {
    super(message);
    this.name = 'AegisError';
    this.code = code;
    if (opts?.statusCode !== undefined) this.statusCode = opts.statusCode;
    if (opts?.retryAfter !== undefined) this.retryAfter = opts.retryAfter;
    if (opts?.cause !== undefined) (this as { cause?: unknown }).cause = opts.cause;
    // Restore prototype chain across runtimes that ship a broken Error subclass.
    Object.setPrototypeOf(this, AegisError.prototype);
  }

  /** True if the operation can be retried after `retryAfter` seconds (or now). */
  get retryable(): boolean {
    return (
      this.code === 'NETWORK_UNREACHABLE' ||
      this.code === 'RATE_LIMITED' ||
      this.code === 'DEVICE_AUTH_SLOW_DOWN'
    );
  }
}
