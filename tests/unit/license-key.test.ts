/**
 * License key generation tests.
 *
 * Tests:
 *   - Generated keys match the AEGIS-XXXX-XXXX-XXXX-XXXX format
 *   - Keys are cryptographically random (no two identical)
 *   - Keys use the correct alphabet (no ambiguous chars like 0/O, 1/I)
 */

import { describe, it, expect } from 'vitest';

const LICENSE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const KEY_PATTERN = /^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

function generateLicenseKey(): string {
  const seg = () => {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => LICENSE_ALPHABET[b % LICENSE_ALPHABET.length]).join('');
  };
  return `AEGIS-${seg()}-${seg()}-${seg()}-${seg()}`;
}

describe('License Key Generation', () => {
  it('should generate keys matching the AEGIS-XXXX-XXXX-XXXX-XXXX format', () => {
    for (let i = 0; i < 100; i++) {
      const key = generateLicenseKey();
      expect(key).toMatch(KEY_PATTERN);
    }
  });

  it('should not contain ambiguous characters in the random segments (0, O, 1, I)', () => {
    for (let i = 0; i < 100; i++) {
      const key = generateLicenseKey();
      // Only check the random segments (after "AEGIS-")
      const segments = key.slice(6);
      expect(segments).not.toContain('0');
      expect(segments).not.toContain('O');
      expect(segments).not.toContain('1');
      expect(segments).not.toContain('I');
    }
  });

  it('should generate unique keys (no collisions in 1000 keys)', () => {
    const keys = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      keys.add(generateLicenseKey());
    }
    expect(keys.size).toBe(1000);
  });
});
