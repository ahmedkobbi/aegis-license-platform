import { ed25519 } from '@noble/curves/ed25519.js';
import { getDevEnv } from './env';

/**
 * License signing service — per master spec §10:
 *   "License-signing private key lives only inside a dedicated signing module
 *    backed by a KMS/Vault — never on a general API server's filesystem, never
 *    in an env var visible to the whole app."
 *
 * In production: the private key is generated inside AWS KMS / GCP KMS /
 * HashiCorp Vault and NEVER leaves the HSM. The signing call is a remote
 * Sign() RPC to the KMS; the API server never sees the raw key bytes.
 *
 * In this demo: we derive a deterministic keypair from AEGIS_SIGNING_SEED
 * so certificates verify across restarts. The public key is exported for
 * embedding in the SDK at build time.
 */

let cachedKeyPair: { publicKey: Uint8Array; privateKey: Uint8Array } | null = null;

function getKeyPair() {
  if (cachedKeyPair) return cachedKeyPair;
  const env = getDevEnv();
  const seedHex = env.AEGIS_SIGNING_SEED ?? '0'.repeat(64);

  // SECURITY: Reject all-zeros seed — it's a known weak key that anyone can guess.
  // In production, the KMS generates the key; this check catches misconfiguration.
  if (seedHex === '0'.repeat(64)) {
    // Generate a random seed for dev mode (deterministic across restarts via env).
    // Log a prominent warning so devs know to set a real seed.
    console.warn('⚠️  AEGIS_SIGNING_SEED is all zeros — generating a random dev seed. SET THIS IN PRODUCTION.');
    const randomSeed = new Uint8Array(32);
    crypto.getRandomValues(randomSeed);
    const privateKey = randomSeed;
    const publicKey = ed25519.getPublicKey(privateKey);
    cachedKeyPair = { publicKey, privateKey };
    return cachedKeyPair;
  }

  // Convert hex seed to 32-byte Uint8Array.
  const seed = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    seed[i] = parseInt(seedHex.slice(i * 2, i * 2 + 2), 16);
  }
  // Use the seed directly as the Ed25519 secret key (valid for @noble/curves v2).
  const privateKey = seed;
  const publicKey = ed25519.getPublicKey(privateKey);
  cachedKeyPair = { publicKey, privateKey };
  return cachedKeyPair;
}

/** Get the public key (32 bytes) — safe to expose, embed in SDK, ship to clients. */
export function getSigningPublicKey(): Uint8Array {
  return getKeyPair().publicKey;
}

/** Get the public key as hex — for embedding in config / SDK builds. */
export function getSigningPublicKeyHex(): string {
  const pk = getSigningPublicKey();
  return Array.from(pk, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sign a license certificate payload with Ed25519.
 * Returns a compact JWT (alg: EdDSA) — three base64url segments.
 *
 * In production this calls KMS Sign() instead of using a local private key.
 */
export function signLicenseCertificate(payload: {
  iss: string;
  sub: string;
  cust: string;
  fp: string;
  ent: { seats?: number; features?: string[]; limits?: Record<string, number> };
  iat: number;
  exp: number;
  nonce: string;
}): string {
  const { privateKey } = getKeyPair();
  const header = { alg: 'EdDSA', typ: 'JWT' };

  const headerB64 = bytesToBase64url(JSON.stringify(header));
  const payloadB64 = bytesToBase64url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;

  const signature = ed25519.sign(new TextEncoder().encode(signingInput), privateKey);
  const sigB64 = bytesToBase64url(signature);

  return `${signingInput}.${sigB64}`;
}

// Minimal base64url helpers (no Node Buffer dependency).
function bytesToBase64url(value: unknown): string {
  const json = typeof value === 'string' ? value : JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
