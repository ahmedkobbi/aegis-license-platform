/**
 * TOTP (Time-Based One-Time Password) implementation per RFC 6238.
 *
 * Generates + verifies 6-digit TOTP codes using HMAC-SHA-256.
 * Compatible with Google Authenticator, Authy, 1Password, etc.
 *
 * Algorithm:
 *   1. T = floor((current_time - T0) / X)   where T0=0, X=30s
 *   2. HMAC = HMAC-SHA256(secret, T)         secret = Base32-decoded key
 *   3. offset = HMAC[19] & 0x0F
 *   4. code = (HMAC[offset..offset+3] & 0x7FFFFFFF) % 10^6
 *
 * SECURITY:
 *   - Allows ±1 time step (±30s) clock drift
 *   - Secret stored hashed (SHA-256) in DB — raw secret only at enrollment
 *   - Constant-time comparison of codes
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

const STEP_SECONDS = 30;
const DIGITS = 6;
const WINDOW = 1; // ±1 step (±30s clock drift tolerance)

// Base32 decode (RFC 4648)
const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(encoded: string): Buffer {
  const cleaned = encoded.replace(/=+$/, '').toUpperCase();
  const bytes: number[] = [];
  let buffer = 0;
  let bitsLeft = 0;

  for (const char of cleaned) {
    const value = BASE32_CHARS.indexOf(char);
    if (value === -1) continue;
    buffer = (buffer << 5) | value;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bytes.push((buffer >> (bitsLeft - 8)) & 0xff);
      bitsLeft -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generate a TOTP code for the current time step.
 *
 * @param secretBase32 - The Base32-encoded secret
 * @param timeStep - Optional: override the time step (for testing)
 * @returns 6-digit code as a string
 */
export function generateTOTP(secretBase32: string, timeStep?: number): string {
  const secret = base32Decode(secretBase32);
  const counter = Math.floor((timeStep ?? Math.floor(Date.now() / 1000)) / STEP_SECONDS);

  // Convert counter to 8-byte big-endian buffer
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  // HMAC-SHA-256
  const hmac = createHmac('sha256', secret).update(counterBuffer).digest();

  // Dynamic truncation
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const code = ((hmac[offset]! & 0x7f) << 24) |
               ((hmac[offset + 1]! & 0xff) << 16) |
               ((hmac[offset + 2]! & 0xff) << 8) |
               (hmac[offset + 3]! & 0xff);

  // Modulo 10^6 for 6 digits
  const otp = code % Math.pow(10, DIGITS);
  return otp.toString().padStart(DIGITS, '0');
}

/**
 * Verify a TOTP code against the secret.
 * Allows ±1 time step (±30s) for clock drift.
 *
 * @param secretBase32 - The Base32-encoded secret
 * @param code - The 6-digit code to verify
 * @returns true if the code is valid within the time window
 */
export function verifyTOTP(secretBase32: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;

  const currentTime = Math.floor(Date.now() / 1000);
  const currentStep = Math.floor(currentTime / STEP_SECONDS);

  // Check current step ± WINDOW
  for (let offset = -WINDOW; offset <= WINDOW; offset++) {
    const stepToCheck = currentStep + offset;
    const expectedCode = generateTOTP(secretBase32, stepToCheck * STEP_SECONDS);

    // Constant-time comparison
    const a = Buffer.from(code);
    const b = Buffer.from(expectedCode);
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return true;
    }
  }

  return false;
}
