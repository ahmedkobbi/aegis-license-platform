import { describe, it, expect } from 'vitest';
import {
  signCertificate,
  verifyCertificate,
  decodeCertificatePayload,
  generateKeyPair,
  type LicenseCertificatePayload,
} from '../src/certificate.js';

describe('certificate — Ed25519 sign/verify round-trip', () => {
  it('verifies a certificate signed by the matching private key', () => {
    const { publicKey, privateKey } = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_001',
      cust: 'cus_test_001',
      fp: 'sha256:abc123',
      ent: { seats: 5, features: ['pro-export'] },
      iat: now,
      exp: now + 365 * 86400,
      nonce: 'nonce-abc',
    };
    const cert = signCertificate(payload, privateKey);
    const decoded = verifyCertificate(cert, publicKey);

    expect(decoded.sub).toBe('lic_test_001');
    expect(decoded.cust).toBe('cus_test_001');
    expect(decoded.ent.features).toEqual(['pro-export']);
    expect(decoded.fp).toBe('sha256:abc123');
  });

  it('rejects a certificate signed by a different private key', () => {
    const signerKeys = generateKeyPair();
    const attackerKeys = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_002',
      cust: 'cus_test_002',
      fp: 'sha256:def456',
      ent: {},
      iat: now,
      exp: now + 86400,
      nonce: 'nonce-def',
    };
    const cert = signCertificate(payload, signerKeys.privateKey);

    // Verifying against the WRONG public key should throw.
    expect(() => verifyCertificate(cert, attackerKeys.publicKey)).toThrow();
  });

  it('rejects an expired certificate', () => {
    const { publicKey, privateKey } = generateKeyPair();
    const past = Math.floor(Date.now() / 1000) - 86400; // 1 day ago
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_003',
      cust: 'cus_test_003',
      fp: 'sha256:ghi789',
      ent: {},
      iat: past - 86400,
      exp: past, // already expired
      nonce: 'nonce-ghi',
    };
    const cert = signCertificate(payload, privateKey);
    expect(() => verifyCertificate(cert, publicKey)).toThrow(/expired/i);
  });

  it('rejects a fingerprint mismatch', () => {
    const { publicKey, privateKey } = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_004',
      cust: 'cus_test_004',
      fp: 'sha256:expected',
      ent: {},
      iat: now,
      exp: now + 86400,
      nonce: 'nonce-jkl',
    };
    const cert = signCertificate(payload, privateKey);
    expect(() => verifyCertificate(cert, publicKey, 'sha256:different')).toThrow(/fingerprint/i);
  });

  it('accepts a fingerprint match', () => {
    const { publicKey, privateKey } = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_005',
      cust: 'cus_test_005',
      fp: 'sha256:match',
      ent: {},
      iat: now,
      exp: now + 86400,
      nonce: 'nonce-mno',
    };
    const cert = signCertificate(payload, privateKey);
    const decoded = verifyCertificate(cert, publicKey, 'sha256:match');
    expect(decoded.fp).toBe('sha256:match');
  });

  it('decodes the payload without verifying (for inspection only)', () => {
    const { privateKey } = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_006',
      cust: 'cus_test_006',
      fp: 'sha256:pqr',
      ent: { seats: 10 },
      iat: now,
      exp: now + 86400,
      nonce: 'nonce-pqr',
    };
    const cert = signCertificate(payload, privateKey);
    const decoded = decodeCertificatePayload(cert);
    expect(decoded.sub).toBe('lic_test_006');
    expect(decoded.ent.seats).toBe(10);
  });

  it('rejects a malformed certificate (wrong number of segments)', () => {
    const { publicKey } = generateKeyPair();
    expect(() => verifyCertificate('only.two', publicKey)).toThrow(/malformed/i);
  });

  it('rejects a tampered payload (signature will not match)', () => {
    const { publicKey, privateKey } = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const payload: LicenseCertificatePayload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_007',
      cust: 'cus_test_007',
      fp: 'sha256:original',
      ent: { seats: 1 },
      iat: now,
      exp: now + 86400,
      nonce: 'nonce-stu',
    };
    const cert = signCertificate(payload, privateKey);
    // Tamper: swap the payload segment for a different one.
    const parts = cert.split('.');
    const tamperedPayload = btoa(JSON.stringify({ ...payload, seats: 999 })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const tamperedCert = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
    expect(() => verifyCertificate(tamperedCert, publicKey)).toThrow();
  });
});
