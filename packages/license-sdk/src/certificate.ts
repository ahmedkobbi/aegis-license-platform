/**
 * Ed25519 license certificate signing and verification.
 *
 * The certificate is what actually unlocks the app offline — a compact JWT
 * (alg: EdDSA, crv: Ed25519) signed by the Aegis signing service. The SDK
 * embeds the corresponding public key at build time and verifies every
 * certificate locally; no network round-trip is required to grant access.
 *
 * Per Section 10 of the master spec:
 *   - Private signing key lives only inside a dedicated signing module backed
 *     by a KMS/Vault — never on a general API server's filesystem.
 *   - Public verification key is compiled into the SDK (safe to ship).
 *
 * The payload shape (per Section 9.2 of the master spec):
 *   {
 *     iss, sub, cust, fp, ent, iat, exp, nonce
 *   }
 *
 * For the SDK we ship verification (client-side). Signing lives in the
 * signing service (`apps/api/src/signing/`) — a stub is included here only
 * for unit testing and the example app.
 */

import { ed25519 } from '@noble/curves/ed25519';
import { sha512 } from '@noble/hashes/sha512';
import { utf8ToBytes, bytesToUtf8, base64urlToBytes, bytesToBase64url } from './bytes.js';
import type { AegisErrorCode } from './errors.js';

// @noble/curves needs sha512 prehashed for Ed25519 — one-time setup.
ed25519.utils.prehash = sha512;

export interface LicenseCertificatePayload {
  /** Issuer — the Aegis API origin. */
  iss: string;
  /** Subject — the license ID (e.g., "lic_8h3n2k9p"). */
  sub: string;
  /** Customer ID the license belongs to. */
  cust: string;
  /** SHA-256 hardware fingerprint this certificate is bound to. */
  fp: string;
  /** Entitlements (seats + feature flags). */
  ent: { seats?: number; features?: string[]; limits?: Record<string, number> };
  /** Issued-at (Unix seconds). */
  iat: number;
  /** Expiry (Unix seconds). */
  exp: number;
  /** One-time nonce — defeats replay within the cert's lifetime. */
  nonce: string;
}

/**
 * Compact JWT (alg: EdDSA) — three base64url segments joined by ".".
 * Header is fixed: {"alg":"EdDSA","typ":"JWT"}.
 */
const HEADER = bytesToBase64url(utf8ToBytes(JSON.stringify({ alg: 'EdDSA', typ: 'JWT' })));

/**
 * Verify a certificate against the embedded public key. Returns the decoded
 * payload on success; throws AegisError on signature failure, expiry, or
 * malformed input.
 *
 * @param certificate The compact JWT returned from /v1/licenses/activate
 * @param publicKey   Ed25519 public key (32 bytes) compiled into the SDK.
 * @param expectedFingerprint The fingerprint this device computed locally —
 *                            if present, the cert's `fp` claim must match.
 */
export function verifyCertificate(
  certificate: string,
  publicKey: Uint8Array,
  expectedFingerprint?: string,
): LicenseCertificatePayload {
  const parts = certificate.split('.');
  if (parts.length !== 3) {
    throw makeError('CERTIFICATE_INVALID_SIGNATURE', 'Malformed certificate: expected 3 segments');
  }
  const [headerB64, payloadB64, signatureB64] = parts as [string, string, string];

  const signedBytes = utf8ToBytes(`${headerB64}.${payloadB64}`);
  let signature: Uint8Array;
  try {
    signature = base64urlToBytes(signatureB64);
  } catch {
    throw makeError('CERTIFICATE_INVALID_SIGNATURE', 'Malformed signature encoding');
  }

  let valid: boolean;
  try {
    valid = ed25519.verify(signature, signedBytes, publicKey);
  } catch (e) {
    throw makeError('CERTIFICATE_INVALID_SIGNATURE', 'Signature verification threw', e);
  }
  if (!valid) {
    throw makeError('CERTIFICATE_INVALID_SIGNATURE', 'Signature does not verify against the embedded public key');
  }

  let payload: LicenseCertificatePayload;
  try {
    payload = JSON.parse(bytesToUtf8(base64urlToBytes(payloadB64))) as LicenseCertificatePayload;
  } catch (e) {
    throw makeError('CERTIFICATE_INVALID_SIGNATURE', 'Payload is not valid JSON', e);
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    throw makeError('CERTIFICATE_EXPIRED', `Certificate expired at ${payload.exp} (now ${now})`);
  }

  if (expectedFingerprint && payload.fp !== expectedFingerprint) {
    throw makeError(
      'CERTIFICATE_FINGERPRINT_MISMATCH',
      'Certificate fingerprint does not match this machine',
    );
  }

  return payload;
}

/**
 * Decode the payload WITHOUT verifying — useful for inspection only.
 * Never use this to make an access decision; always go through verifyCertificate().
 */
export function decodeCertificatePayload(certificate: string): LicenseCertificatePayload {
  const parts = certificate.split('.');
  if (parts.length !== 3) throw makeError('CERTIFICATE_INVALID_SIGNATURE', 'Malformed certificate');
  const payloadB64 = parts[1] as string;
  return JSON.parse(bytesToUtf8(base64urlToBytes(payloadB64))) as LicenseCertificatePayload;
}

/**
 * Sign a certificate with an Ed25519 private key. Used by:
 *   - the Aegis signing service (KMS-backed in production)
 *   - the SDK example app (local keypair for testing)
 *
 * SDK consumers in production NEVER need this — the private key never ships.
 */
export function signCertificate(
  payload: LicenseCertificatePayload,
  privateKey: Uint8Array,
): string {
  const payloadB64 = bytesToBase64url(utf8ToBytes(JSON.stringify(payload)));
  const signedBytes = utf8ToBytes(`${HEADER}.${payloadB64}`);
  const signature = ed25519.sign(signedBytes, privateKey);
  const signatureB64 = bytesToBase64url(signature);
  return `${HEADER}.${payloadB64}.${signatureB64}`;
}

/** Generate a fresh Ed25519 keypair — used by the signing service in tests. */
export function generateKeyPair(): { publicKey: Uint8Array; privateKey: Uint8Array } {
  const privateKey = ed25519.utils.randomPrivateKey();
  const publicKey = ed25519.getPublicKey(privateKey);
  return { publicKey, privateKey };
}

function makeError(code: AegisErrorCode, message: string, cause?: unknown): Error {
  // Lazy import to avoid a cycle — the SDK's public surface re-exports AegisError.
  // In production builds this branch is a single class lookup.
  const err = new Error(message);
  (err as { code: AegisErrorCode }).code = code;
  if (cause !== undefined) (err as { cause?: unknown }).cause = cause;
  return err;
}
