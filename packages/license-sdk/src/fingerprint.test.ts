import { describe, it, expect } from 'vitest';
import { computeFingerprint, fingerprintsMatch } from '../src/fingerprint.js';

describe('fingerprint — SHA-256 hardware fingerprint', () => {
  it('produces a stable sha256: prefixed hash for the same input', () => {
    const input = {
      machineGuid: '550e8400-e29b-41d4-a716-446655440000',
      diskSerial: 'WD-WMC1S1234567',
      primaryNicMac: 'aa:bb:cc:dd:ee:ff',
    };
    const fp1 = computeFingerprint(input);
    const fp2 = computeFingerprint(input);
    expect(fp1).toBe(fp2);
    expect(fp1.startsWith('sha256:')).toBe(true);
    expect(fp1.length).toBeGreaterThan(64); // prefix + 64 hex chars
  });

  it('produces different hashes for different inputs', () => {
    const fp1 = computeFingerprint({ machineGuid: 'A', diskSerial: 'B' });
    const fp2 = computeFingerprint({ machineGuid: 'C', diskSerial: 'D' });
    expect(fp1).not.toBe(fp2);
  });

  it('is case-insensitive and trims whitespace (so "AA " and "aa" match)', () => {
    const fp1 = computeFingerprint({ machineGuid: '  AA  ', diskSerial: 'BB' });
    const fp2 = computeFingerprint({ machineGuid: 'aa', diskSerial: 'bb' });
    expect(fp1).toBe(fp2);
  });

  it('is order-independent (keys are sorted before hashing)', () => {
    const fp1 = computeFingerprint({ machineGuid: 'A', diskSerial: 'B' });
    const fp2 = computeFingerprint({ diskSerial: 'B', machineGuid: 'A' });
    expect(fp1).toBe(fp2);
  });

  it('throws if no identifiers are provided', () => {
    expect(() => computeFingerprint({})).toThrow(/at least one/);
  });

  it('ignores empty string identifiers', () => {
    const fp1 = computeFingerprint({ machineGuid: 'A', diskSerial: '' });
    const fp2 = computeFingerprint({ machineGuid: 'A' });
    expect(fp1).toBe(fp2);
  });

  it('fingerprintsMatch is constant-time and handles length mismatches', () => {
    expect(fingerprintsMatch('sha256:abc', 'sha256:abc')).toBe(true);
    expect(fingerprintsMatch('sha256:abc', 'sha256:abd')).toBe(false);
    expect(fingerprintsMatch('sha256:abc', 'different-length')).toBe(false);
  });
});
