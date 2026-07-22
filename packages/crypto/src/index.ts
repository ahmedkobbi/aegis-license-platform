/**
 * @aegis/crypto — Ed25519 signing/verification helpers shared between
 * the API signing service and the SDK.
 *
 * Per master spec §5:
 *   "packages/crypto/ — Ed25519 signing/verification helpers"
 *
 * Per §6: "License signing: Node's native crypto module, Ed25519 (alg: EdDSA)"
 * Per §10: "License-signing private key lives only inside a dedicated signing
 *   module backed by a KMS/Vault."
 */

import { ed25519 } from '@noble/curves/ed25519.js';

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

export function generateKeyPair(): { publicKey: Uint8Array; privateKey: Uint8Array } {
  const privateKey = ed25519.utils.randomSecretKey();
  const publicKey = ed25519.getPublicKey(privateKey);
  return { publicKey, privateKey };
}

export function signCertificate(payload: LicenseCertificatePayload, privateKey: Uint8Array): string {
  const header = { alg: 'EdDSA', typ: 'JWT' };
  const headerB64 = bytesToBase64url(JSON.stringify(header));
  const payloadB64 = bytesToBase64url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = ed25519.sign(new TextEncoder().encode(signingInput), privateKey);
  return `${signingInput}.${bytesToBase64url(signature)}`;
}

export function verifyCertificate(
  certificate: string,
  publicKey: Uint8Array,
  expectedFingerprint?: string,
): LicenseCertificatePayload | null {
  const parts = certificate.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = base64urlToBytes(sigB64);

  if (!ed25519.verify(signature, new TextEncoder().encode(signingInput), publicKey)) return null;

  let payload: LicenseCertificatePayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(base64urlToBytes(payloadB64)));
  } catch {
    return null;
  }

  if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
  if (expectedFingerprint && payload.fp !== expectedFingerprint) return null;
  return payload;
}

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
