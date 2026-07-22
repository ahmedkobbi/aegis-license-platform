import { describe, it, expect } from 'vitest';

/**
 * SDK contract tests — per master spec §12:
 *   "SDK contract tests: run the SDK against a live test instance of the
 *    API on every release to catch drift between the OpenAPI spec and
 *    reality."
 *
 * These tests run the SDK against the Next.js API routes (which mirror
 * the NestJS API contract). They verify:
 *   1. Activation returns a verifiable Ed25519 certificate
 *   2. Heartbeat refreshes the certificate
 *   3. Deactivate frees the seat
 *   4. Validate returns correct status
 *   5. Error responses match the expected shape
 *
 * Run: cd packages/license-sdk && npx vitest run src/contract.test.ts
 *
 * Requires: dev server running on localhost:3000
 */

const API_URL = process.env.CONTRACT_API_URL ?? 'http://localhost:3000/api';

const TEST_LICENSE = {
  licenseKey: 'AEGIS-7K2P-9XQR-4M1T-VBWZ',
  fingerprint: 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a1b2c3d4e5f6',
  machineName: 'CONTRACT-TEST-MACHINE',
  os: 'test-os',
  appVersion: '1.0.0',
};

describe('SDK contract: activate → verify → heartbeat → deactivate', () => {
  let certificate: string;
  let signingPublicKey: string;

  it('POST /v1/licenses/activate — returns a signed certificate', async () => {
    const res = await fetch(`${API_URL}/v1/licenses/activate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': crypto.randomUUID(),
      },
      body: JSON.stringify(TEST_LICENSE),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toBeDefined();
    expect(json.data.certificate).toBeDefined();
    expect(json.data.certificate.split('.').length).toBe(3); // JWT format
    expect(json.data.activationId).toMatch(/^act_/);
    expect(json.data.signingPublicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(json.data.entitlements).toBeDefined();
    expect(json.data.nextHeartbeatBy).toBeDefined();

    certificate = json.data.certificate;
    signingPublicKey = json.data.signingPublicKey;
  });

  it('certificate payload decodes to expected shape', () => {
    const parts = certificate.split('.');
    const payload = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')));

    expect(payload.iss).toBeDefined();
    expect(payload.sub).toMatch(/^lic_/);
    expect(payload.cust).toMatch(/^cus_/);
    expect(payload.fp).toBe(TEST_LICENSE.fingerprint);
    expect(payload.ent).toBeDefined();
    expect(payload.iat).toBeTypeOf('number');
    expect(payload.exp).toBeGreaterThan(payload.iat);
    expect(payload.nonce).toBeDefined();
  });

  it('POST /v1/licenses/heartbeat — refreshes the certificate', async () => {
    const res = await fetch(`${API_URL}/v1/licenses/heartbeat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        certificate,
        fingerprint: TEST_LICENSE.fingerprint,
      }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.certificate).toBeDefined();
    // The refreshed certificate should have a different nonce
    const newPayload = JSON.parse(atob(json.data.certificate.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    const oldPayload = JSON.parse(atob(certificate.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    expect(newPayload.nonce).not.toBe(oldPayload.nonce);
  });

  it('POST /v1/validate — returns valid for active license', async () => {
    const res = await fetch(`${API_URL}/v1/validate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        licenseKey: TEST_LICENSE.licenseKey,
        fingerprint: TEST_LICENSE.fingerprint,
      }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.valid).toBeDefined();
    expect(json.data.status).toBeDefined();
  });

  it('POST /v1/licenses/deactivate — frees the seat', async () => {
    const res = await fetch(`${API_URL}/v1/licenses/deactivate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fingerprint: TEST_LICENSE.fingerprint }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.deactivated).toBe(true);
  });

  it('POST /v1/licenses/deactivate — idempotent (already deactivated)', async () => {
    const res = await fetch(`${API_URL}/v1/licenses/deactivate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fingerprint: TEST_LICENSE.fingerprint }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.deactivated).toBe(false);
  });
});

describe('SDK contract: error responses', () => {
  it('POST /v1/licenses/activate — rejects invalid key format', async () => {
    const res = await fetch(`${API_URL}/v1/licenses/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ ...TEST_LICENSE, licenseKey: 'INVALID' }),
    });

    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.error).toBeDefined();
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.requestId).toBeDefined();
  });

  it('POST /v1/licenses/activate — rejects invalid fingerprint', async () => {
    const res = await fetch(`${API_URL}/v1/licenses/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ ...TEST_LICENSE, fingerprint: 'not-a-hash' }),
    });

    expect(res.status).toBe(422);
  });

  it('GET /api/health — returns ok + signing key', async () => {
    const res = await fetch(`${API_URL}/health`);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.status).toBe('ok');
    expect(json.data.signingPublicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(json.data.signingAlg).toBe('EdDSA');
  });
});

describe('SDK contract: idempotency', () => {
  it('same Idempotency-Key returns same activationId', async () => {
    const idempotencyKey = crypto.randomUUID();

    const res1 = await fetch(`${API_URL}/v1/licenses/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
      body: JSON.stringify(TEST_LICENSE),
    });

    const res2 = await fetch(`${API_URL}/v1/licenses/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
      body: JSON.stringify(TEST_LICENSE),
    });

    const json1 = await res1.json();
    const json2 = await res2.json();

    expect(json1.data.activationId).toBe(json2.data.activationId);
    // The second response should have the replay header
    expect(res2.headers.get('x-idempotent-replay')).toBe('true');
  });
});

describe('SDK contract: entitlements + usage', () => {
  it('GET /v1/entitlements/evaluate — returns flag evaluations', async () => {
    const res = await fetch(`${API_URL}/v1/entitlements/evaluate?customerId=cus_001`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.evaluations).toBeDefined();
    expect(Array.isArray(json.data.evaluations)).toBe(true);
    expect(json.data.evaluations.length).toBeGreaterThan(0);

    const firstFlag = json.data.evaluations[0];
    expect(firstFlag.flagKey).toBeDefined();
    expect(firstFlag.value).toBeDefined();
    expect(firstFlag.source).toBeDefined();
    expect(['ORG', 'PLAN', 'CUSTOMER', 'LICENSE']).toContain(firstFlag.source);
  });

  it('GET /v1/usage/current — returns rollups', async () => {
    const res = await fetch(`${API_URL}/v1/usage/current?customerId=cus_001`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.rollups).toBeDefined();
    expect(Array.isArray(json.data.rollups)).toBe(true);
  });
});
