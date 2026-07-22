/**
 * @aegis/license-sdk — embeddable client for the Aegis licensing platform.
 *
 * What this SDK does (per Section 9 of the master spec):
 *
 * 1. Authenticates the user via OAuth 2.0 Device Authorization Grant (RFC 8628)
 *    — the desktop app never sees a password and doesn't need a browser.
 * 2. Activates a license against a hashed hardware fingerprint (SHA-256 of
 *    stable machine identifiers — raw identifiers never leave the device).
 * 3. Verifies the signed offline license certificate (Ed25519 / EdDSA)
 *    locally, in milliseconds, with zero network round-trips to unlock the app.
 * 4. Heartbeats periodically to catch revocations, plan changes, or remote
 *    commands (LOCK / WIPE_LICENSE). If unreachable, enters a configurable
 *    offline grace window before soft-locking features.
 * 5. Detects clock-rollback (defeats trial-reset-via-clock-rollback) by
 *    tracking the last known-good server timestamp.
 * 6. Executes the tightly-scoped WIPE_LICENSE command — only touching the
 *    licensed app's own local state (certificate, cached tokens, config),
 *    never user documents, never other apps, never OS-level changes.
 *
 * Wire protocol is documented in `docs/ARCHITECTURE.md` and Section 9 of the
 * master prompt. The SDK is a thin client over that protocol — every platform
 * with an HTTP client, SHA-256, and Ed25519 verification can implement it.
 *
 * @packageDocumentation
 */

export { AegisClient } from './client.js';
export type {
  AegisClientOptions,
  ActivationResult,
  HeartbeatResult,
  AegisErrorCode,
} from './client.js';

export {
  signCertificate,
  verifyCertificate,
  decodeCertificatePayload,
  type LicenseCertificatePayload,
} from './certificate.js';

export {
  computeFingerprint,
  type FingerprintInput,
} from './fingerprint.js';

export {
  startDeviceFlow,
  pollDeviceToken,
  type DeviceCodeResponse,
  type DeviceTokenResponse,
} from './device-auth.js';

export {
  SecureStorage,
  type SecureStorageBackend,
  MemoryStorage,
} from './storage.js';

export {
  HeartbeatScheduler,
  type HeartbeatState,
} from './heartbeat.js';

export {
  UsageMeter,
  type UsageMeterOptions,
  type CurrentUsage,
} from './usage-meter.js';

export {
  checkIntegrity,
  detectDebugger,
  type TamperSignal,
} from './tamper.js';

export {
  handleRemoteCommand,
  type RemoteCommand,
  type CommandAck,
} from './lock-wipe.js';

export { AegisError } from './errors.js';

export {
  getSdkMessages,
  detectLocale,
  type SdkLocale,
  type SdkMessages,
} from './i18n.js';
