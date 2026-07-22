import { Injectable, Logger } from '@nestjs/common';
import { ed25519 } from '@noble/curves/ed25519.js';

/**
 * License signing service — Ed25519.
 *
 * Per master spec §10:
 *   "License-signing private key lives only inside a dedicated signing
 *    module backed by a KMS/Vault — never on a general API server's
 *    filesystem, never in an env var visible to the whole app."
 *
 * In production: the private key is generated inside AWS KMS / GCP KMS /
 * HashiCorp Vault and NEVER leaves the HSM. The signing call is a remote
 * Sign() RPC to the KMS; the API server never sees the raw key bytes.
 *
 * In this demo: we derive a deterministic keypair from AEGIS_SIGNING_SEED
 * so certificates verify across restarts.
 */

export interface LicenseCertificatePayload {
  iss: string;
  sub: string;
  cust: string;
  fp: string;
  ent: { seats?: number; features?: string[]; limits?: Record<string, number> };
  iat: number;
  exp: number;
  nonce: string;
}

let cachedKeyPair: { publicKey: Uint8Array; privateKey: Uint8Array } | null = null;

function getKeyPair() {
  if (cachedKeyPair) return cachedKeyPair;
  const seedHex = process.env.AEGIS_SIGNING_SEED ?? '0'.repeat(64);
  const seed = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    seed[i] = parseInt(seedHex.slice(i * 2, i * 2 + 2), 16);
  }
  const privateKey = seed;
  const publicKey = ed25519.getPublicKey(privateKey);
  cachedKeyPair = { publicKey, privateKey };
  return cachedKeyPair;
}

@Injectable()
export class SigningService {
  private readonly logger = new Logger(SigningService.name);

  getPublicKey(): Uint8Array {
    return getKeyPair().publicKey;
  }

  getPublicKeyHex(): string {
    const pk = this.getPublicKey();
    return Array.from(pk, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Sign a license certificate payload with Ed25519.
   * Returns a compact JWT (alg: EdDSA) — three base64url segments.
   */
  signLicenseCertificate(payload: LicenseCertificatePayload): string {
    const { privateKey } = getKeyPair();
    const header = { alg: 'EdDSA', typ: 'JWT' };

    const headerB64 = bytesToBase64url(JSON.stringify(header));
    const payloadB64 = bytesToBase64url(JSON.stringify(payload));
    const signingInput = `${headerB64}.${payloadB64}`;

    const signature = ed25519.sign(new TextEncoder().encode(signingInput), privateKey);
    const sigB64 = bytesToBase64url(signature);

    return `${signingInput}.${sigB64}`;
  }

  /**
   * Verify a certificate's signature (for heartbeat + validate).
   */
  verifyLicenseCertificate(certificate: string, expectedFingerprint?: string): LicenseCertificatePayload | null {
    const parts = certificate.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
    const signingInput = `${headerB64}.${payloadB64}`;
    const signature = base64urlToBytes(sigB64);
    const { publicKey } = getKeyPair();

    const valid = ed25519.verify(signature, new TextEncoder().encode(signingInput), publicKey);
    if (!valid) return null;

    let payload: LicenseCertificatePayload;
    try {
      payload = JSON.parse(bytesToUtf8(base64urlToBytes(payloadB64)));
    } catch {
      return null;
    }

    // Check expiry.
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

    // Check fingerprint if provided.
    if (expectedFingerprint && payload.fp !== expectedFingerprint) return null;

    return payload;
  }
}

// Minimal base64url helpers.
function bytesToBase64url(value: unknown): string {
  const json = typeof value === 'string' ? value : JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}
