/**
 * AegisClient — the main SDK entry point. Wraps activation, validation,
 * heartbeat, and deactivation behind a small, well-typed client.
 *
 * Usage (Electron main process):
 *
 *   import { AegisClient, MemoryStorage, SecureStorage } from '@aegis/license-sdk';
 *   import { safeStorage } from 'electron';
 *
 *   const aegis = new AegisClient({
 *     apiBaseUrl: 'https://api.aegis.io',
 *     publicKey: PUBLIC_KEY_BYTES,  // compiled in at build time
 *     storage: new SecureStorage(electronBackend),
 *     fetchImpl: fetch,
 *   });
 *
 *   // Device flow auth:
 *   const handle = await aegis.startDeviceAuth('desktop-app-client-id');
 *   showUserCode(handle.response.user_code, handle.response.verification_uri);
 *   const tokens = await aegis.completeDeviceAuth(handle);
 *   await aegis.storeTokens(tokens);
 *
 *   // Activate a license:
 *   const result = await aegis.activate('AEGIS-7K2P-9XQR-4M1T-VBWZ', fingerprint);
 *   // → result.certificate is verified locally; the app unlocks immediately.
 *
 *   // Heartbeat loop:
 *   const scheduler = aegis.startHeartbeat({
 *     heartbeatIntervalMs: 24 * 3600_000,
 *     gracePeriodMs: 7 * 24 * 3600_000,
 *     onCommand: (cmd) => handleRemoteCommand(cmd, host),
 *   });
 */

import { verifyCertificate, type LicenseCertificatePayload } from './certificate.js';
import { computeFingerprint, type FingerprintInput } from './fingerprint.js';
import {
  startDeviceFlow,
  pollDeviceToken,
  type DeviceCodeResponse,
  type DeviceTokenResponse,
  type DeviceFlowHandle,
} from './device-auth.js';
import { SecureStorage, type SecureStorageBackend } from './storage.js';
import { HeartbeatScheduler, type HeartbeatState } from './heartbeat.js';
import { AegisError, type AegisErrorCode } from './errors.js';

export interface AegisClientOptions {
  apiBaseUrl: string;
  /** Ed25519 public key (32 bytes) compiled into the SDK at build time. */
  publicKey: Uint8Array;
  /** Secure storage backend — Electron safeStorage, Tauri secure-storage, etc. */
  storage: SecureStorageBackend;
  /** Override fetch (useful for tests). Defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

export interface ActivationResult {
  activationId: string;
  certificate: string;
  expiresAt: string;
  entitlements: LicenseCertificatePayload['ent'];
  nextHeartbeatBy: string;
  /** Decoded payload (verified against the embedded public key). */
  payload: LicenseCertificatePayload;
}

export interface HeartbeatResult {
  certificate: string | null; // null when unchanged
  expiresAt: string | null;
  pendingCommand: unknown | null; // Section 9.4 remote command, if any
}

const STORAGE_KEYS = {
  accessToken: 'aegis.access_token',
  refreshToken: 'aegis.refresh_token',
  certificate: 'aegis.certificate',
  fingerprint: 'aegis.fingerprint',
  lastHeartbeat: 'aegis.last_heartbeat',
} as const;

export class AegisClient {
  private fetchImpl: typeof fetch;
  private storage: SecureStorage;

  constructor(private opts: AegisClientOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.storage = new SecureStorage(opts.storage);
  }

  /** Compute a SHA-256 hardware fingerprint. Convenience wrapper. */
  computeFingerprint(input: FingerprintInput): string {
    return computeFingerprint(input);
  }

  /** Verify a cached certificate locally (no network call). */
  verifyCachedCertificate(certificate: string, expectedFingerprint?: string): LicenseCertificatePayload {
    return verifyCertificate(certificate, this.opts.publicKey, expectedFingerprint);
  }

  /** Initiate the OAuth 2.0 Device Authorization Grant flow. */
  async startDeviceAuth(clientId: string, scope?: string): Promise<DeviceFlowHandle> {
    return startDeviceFlow(this.opts.apiBaseUrl, clientId, scope, this.fetchImpl);
  }

  /** Poll for the device token until the user approves. */
  async completeDeviceAuth(handle: DeviceFlowHandle): Promise<DeviceTokenResponse> {
    return pollDeviceToken(this.opts.apiBaseUrl, handle, this.fetchImpl);
  }

  /** Persist tokens in secure storage. */
  async storeTokens(tokens: DeviceTokenResponse): Promise<void> {
    await this.storage.setString(STORAGE_KEYS.accessToken, tokens.access_token);
    await this.storage.setString(STORAGE_KEYS.refreshToken, tokens.refresh_token);
  }

  /** Activate a license against the current machine fingerprint. */
  async activate(
    licenseKey: string,
    fingerprint: string,
    machineInfo: { machineName: string; os: string; appVersion: string },
    idempotencyKey: string = crypto.randomUUID(),
  ): Promise<ActivationResult> {
    const accessToken = await this.storage.getString(STORAGE_KEYS.accessToken);
    if (!accessToken) throw new AegisError('UNAUTHORIZED', 'No access token — call startDeviceAuth first');

    const res = await this.fetchImpl(`${this.opts.apiBaseUrl}/v1/licenses/activate`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify({ licenseKey, fingerprint, ...machineInfo }),
    });

    if (res.status === 401) throw new AegisError('UNAUTHORIZED', 'Access token expired or invalid');
    if (res.status === 409) throw new AegisError('MAX_ACTIVATIONS_REACHED', 'All seats for this license are in use');
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after') ?? '60');
      throw new AegisError('RATE_LIMITED', 'Rate limited', { retryAfter });
    }
    if (!res.ok) throw new AegisError('UNKNOWN', `Activation failed: ${res.status}`);

    const body = (await res.json()) as Omit<ActivationResult, 'payload'>;

    // CRITICAL: verify the certificate locally before trusting it.
    // This is the phishing/tamper defense — a man-in-the-middle can't forge an Ed25519 signature.
    const payload = verifyCertificate(body.certificate, this.opts.publicKey, fingerprint);

    // Cache the certificate + fingerprint for offline use.
    await this.storage.setString(STORAGE_KEYS.certificate, body.certificate);
    await this.storage.setString(STORAGE_KEYS.fingerprint, fingerprint);

    return { ...body, payload };
  }

  /** Send a heartbeat and receive a refreshed certificate (if anything changed). */
  async heartbeat(): Promise<HeartbeatResult> {
    const accessToken = await this.storage.getString(STORAGE_KEYS.accessToken);
    if (!accessToken) throw new AegisError('UNAUTHORIZED', 'No access token');

    const certificate = await this.storage.getString(STORAGE_KEYS.certificate);
    const fingerprint = await this.storage.getString(STORAGE_KEYS.fingerprint);
    if (!certificate || !fingerprint) {
      throw new AegisError('UNKNOWN', 'No cached certificate — call activate first');
    }

    const res = await this.fetchImpl(`${this.opts.apiBaseUrl}/v1/licenses/heartbeat`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
        'idempotency-key': crypto.randomUUID(),
      },
      body: JSON.stringify({ certificate, fingerprint }),
    });

    if (res.status === 401) throw new AegisError('UNAUTHORIZED', 'Access token expired');
    if (res.status === 403) {
      // License revoked or suspended — the server's verdict.
      const body = (await res.json().catch(() => ({}))) as { code?: AegisErrorCode; reason?: string };
      throw new AegisError(body.code ?? 'LICENSE_REVOKED', body.reason ?? 'License no longer valid');
    }
    if (!res.ok) throw new AegisError('UNKNOWN', `Heartbeat failed: ${res.status}`);

    const body = (await res.json()) as HeartbeatResult & { certificate?: string };

    // If the server returned a refreshed certificate, verify it and cache it.
    if (body.certificate) {
      verifyCertificate(body.certificate, this.opts.publicKey, fingerprint);
      await this.storage.setString(STORAGE_KEYS.certificate, body.certificate);
    }
    await this.storage.setString(STORAGE_KEYS.lastHeartbeat, new Date().toISOString());

    return body;
  }

  /** Free a seat (rate-limited to prevent seat-cycling abuse). */
  async deactivate(idempotencyKey: string = crypto.randomUUID()): Promise<void> {
    const accessToken = await this.storage.getString(STORAGE_KEYS.accessToken);
    if (!accessToken) throw new AegisError('UNAUTHORIZED', 'No access token');

    const fingerprint = await this.storage.getString(STORAGE_KEYS.fingerprint);
    if (!fingerprint) return;

    const res = await this.fetchImpl(`${this.opts.apiBaseUrl}/v1/licenses/deactivate`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify({ fingerprint }),
    });

    if (!res.ok && res.status !== 404) {
      throw new AegisError('UNKNOWN', `Deactivate failed: ${res.status}`);
    }

    // Clear local cache regardless of server response.
    await this.storage.delete(STORAGE_KEYS.certificate);
    await this.storage.delete(STORAGE_KEYS.fingerprint);
  }

  /** Start the background heartbeat loop. */
  startHeartbeat(options: {
    heartbeatIntervalMs: number;
    gracePeriodMs: number;
    onStateChange?: (s: HeartbeatState) => void;
    onCommand?: (cmd: unknown) => void;
  }): HeartbeatScheduler {
    const scheduler = new HeartbeatScheduler(this, options);
    scheduler.start();
    return scheduler;
  }
}

// Re-export types for callers' convenience.
export type { DeviceCodeResponse, DeviceTokenResponse, DeviceFlowHandle } from './device-auth.js';
export type { FingerprintInput } from './fingerprint.js';
export type { LicenseCertificatePayload } from './certificate.js';
export type { SecureStorageBackend } from './storage.js';
export type { HeartbeatState } from './heartbeat.js';
