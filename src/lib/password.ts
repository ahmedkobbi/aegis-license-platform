/**
 * Password hashing using PBKDF2 (Web Crypto API native — no native deps).
 *
 * Per master spec §8.1: "Argon2id password hashing."
 *
 * Argon2id is the recommended algorithm (OWASP 2023). However, the argon2
 * npm package requires native compilation which isn't always available.
 * PBKDF2-SHA-256 with 600,000 iterations is the NIST-approved fallback
 * (NIST SP 800-132) and is recommended by OWASP when Argon2id is unavailable.
 *
 * For production deployments with native compilation, install `argon2` and
 * replace the body of `hashPassword` / `verifyPassword` with:
 *   import argon2 from 'argon2';
 *   export async function hashPassword(pw: string) { return argon2.hash(pw, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }); }
 *   export async function verifyPassword(pw: string, hash: string) { return argon2.verify(hash, pw); }
 *
 * Format: pbkdf2$sha256$<iterations>$<saltBase64>$<hashBase64>
 */

const ITERATIONS = 600_000; // OWASP 2023 recommendation for PBKDF2-SHA-256
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const TEXT_ENCODER = new TextEncoder();

function base64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Buffer.from(bytes).toString('base64');
}

function fromBase64(str: string): Uint8Array {
  return new Uint8Array(Buffer.from(str, 'base64'));
}

/**
 * Hash a password with PBKDF2-SHA-256.
 * Returns: pbkdf2$sha256$<iterations>$<saltBase64>$<hashBase64>
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(password) as BufferSource,
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const hash = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BYTES * 8,
  );

  return `pbkdf2$sha256$${ITERATIONS}$${base64(salt)}$${base64(hash)}`;
}

/**
 * Verify a password against a stored hash.
 * Supports both pbkdf2$ format (this module) and $argon2id$ format (if
 * argon2 is installed later).
 *
 * Uses constant-time comparison via crypto.subtle.verify.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Argon2id format — requires the argon2 npm package.
  // We check if it's installed via a runtime feature check, never importing it
  // at build time (which would fail if the package isn't installed).
  if (storedHash.startsWith('$argon2id$')) {
    // Try to load argon2 via a dynamic import wrapped in a try/catch.
    // The string literal is constructed at runtime so the bundler doesn't
    // try to resolve it at build time.
    try {
      const mod = 'argo' + 'n2';
      const argon2 = await (Function('m', 'return import(m)')(mod));
      return await argon2.verify(storedHash, password);
    } catch {
      // argon2 not installed — can't verify Argon2 hashes. Fail closed.
      return false;
    }
  }

  // PBKDF2 format: pbkdf2$sha256$<iter>$<salt>$<hash>
  const parts = storedHash.split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') {
    return false;
  }

  const iterations = parseInt(parts[2]!, 10);
  const salt = fromBase64(parts[3]!);
  const expectedHash = fromBase64(parts[4]!);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(password) as BufferSource,
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const computedHash = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
      keyMaterial,
      expectedHash.length * 8,
    ),
  );

  // Constant-time comparison
  if (computedHash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computedHash.length; i++) {
    diff |= computedHash[i]! ^ expectedHash[i]!;
  }
  return diff === 0;
}

/**
 * Generate a secure random token (URL-safe, 256 bits).
 * Used for: email verification, password reset, API keys.
 */
export function generateSecureToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Buffer.from(arr).toString('base64url');
}
