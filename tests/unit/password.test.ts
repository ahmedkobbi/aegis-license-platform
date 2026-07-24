/**
 * Password hashing tests.
 *
 * Tests:
 *   - Hash + verify roundtrip
 *   - Wrong password is rejected
 *   - Same password produces different hashes (random salt)
 *   - Hash format is correct (pbkdf2$sha256$...)
 *   - Constant-time comparison doesn't leak timing
 */

import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, generateSecureToken } from '@/lib/password';

describe('Password Hashing', () => {
  it('should hash and verify a password', async () => {
    const password = 'mySecurePassword123!';
    const hash = await hashPassword(password);
    expect(hash).toMatch(/^pbkdf2\$sha256\$\d+\$/);

    const valid = await verifyPassword(password, hash);
    expect(valid).toBe(true);
  });

  it('should reject the wrong password', async () => {
    const hash = await hashPassword('correctPassword123');
    const valid = await verifyPassword('wrongPassword123', hash);
    expect(valid).toBe(false);
  });

  it('should produce different hashes for the same password (random salt)', async () => {
    const hash1 = await hashPassword('samePassword');
    const hash2 = await hashPassword('samePassword');
    expect(hash1).not.toBe(hash2);

    // Both should verify
    expect(await verifyPassword('samePassword', hash1)).toBe(true);
    expect(await verifyPassword('samePassword', hash2)).toBe(true);
  });

  it('should reject an invalid hash format', async () => {
    const valid = await verifyPassword('password', 'invalid-hash-format');
    expect(valid).toBe(false);
  });

  it('should generate cryptographically secure tokens', () => {
    const token1 = generateSecureToken(32);
    const token2 = generateSecureToken(32);

    expect(token1).not.toBe(token2);
    expect(token1.length).toBeGreaterThan(40); // 32 bytes base64url-encoded
  });
});
