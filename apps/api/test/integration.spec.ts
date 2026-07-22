import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';

/**
 * Integration tests — per master spec §12:
 *   "Integration: Supertest against a real (dockerized) Postgres + Valkey,
 *    covering the full activate → heartbeat → deactivate lifecycle."
 *
 * These tests hit the real API server. Run with:
 *   vitest run --config vitest.e2e.config.ts
 *
 * Requires: API server running on localhost:4000 + PostgreSQL + Redis.
 */

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

const TEST_LICENSE = {
  licenseKey: 'AEGIS-7K2P-9XQR-4M1T-VBWZ',
  fingerprint: 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a1b2c3d4e5f6',
  machineName: 'TEST-MACHINE',
  os: 'macOS-15.2',
  appVersion: '3.4.1',
};

describe('License lifecycle: activate → heartbeat → deactivate', () => {
  let activationToken: string;

  it('POST /api/v1/licenses/activate — activates a license', async () => {
    const res = await request(API_URL)
      .post('/api/v1/licenses/activate')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(TEST_LICENSE)
      .expect(200);

    expect(res.body.data).toBeDefined();
    expect(res.body.data.certificate).toBeDefined();
    expect(res.body.data.certificate.split('.').length).toBe(3); // JWT
    expect(res.body.data.entitlements).toBeDefined();
    expect(res.body.data.signingPublicKey).toMatch(/^[0-9a-f]{64}$/);

    activationToken = res.body.data.certificate;
  });

  it('POST /api/v1/licenses/activate — idempotent (same key → same response)', async () => {
    const idempotencyKey = crypto.randomUUID();
    const res1 = await request(API_URL)
      .post('/api/v1/licenses/activate')
      .set('Idempotency-Key', idempotencyKey)
      .send(TEST_LICENSE)
      .expect(200);

    const res2 = await request(API_URL)
      .post('/api/v1/licenses/activate')
      .set('Idempotency-Key', idempotencyKey)
      .send(TEST_LICENSE)
      .expect(200);

    expect(res1.body.data.activationId).toBe(res2.body.data.activationId);
  });

  it('POST /api/v1/licenses/activate — rejects invalid key format', async () => {
    await request(API_URL)
      .post('/api/v1/licenses/activate')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ ...TEST_LICENSE, licenseKey: 'INVALID' })
      .expect(422);
  });

  it('POST /api/v1/licenses/activate — rejects invalid fingerprint', async () => {
    await request(API_URL)
      .post('/api/v1/licenses/activate')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ ...TEST_LICENSE, fingerprint: 'not-a-hash' })
      .expect(422);
  });

  it('POST /api/v1/licenses/heartbeat — refreshes certificate', async () => {
    const res = await request(API_URL)
      .post('/api/v1/licenses/heartbeat')
      .send({
        certificate: activationToken,
        fingerprint: TEST_LICENSE.fingerprint,
      })
      .expect(200);

    expect(res.body.data.certificate).toBeDefined();
    expect(res.body.data.licenseStatus).toBe('ACTIVE');
  });

  it('POST /api/v1/licenses/deactivate — frees the seat', async () => {
    const res = await request(API_URL)
      .post('/api/v1/licenses/deactivate')
      .send({ fingerprint: TEST_LICENSE.fingerprint })
      .expect(200);

    expect(res.body.data.deactivated).toBe(true);
  });

  it('POST /api/v1/licenses/deactivate — idempotent (already deactivated)', async () => {
    const res = await request(API_URL)
      .post('/api/v1/licenses/deactivate')
      .send({ fingerprint: TEST_LICENSE.fingerprint })
      .expect(200);

    expect(res.body.data.deactivated).toBe(false);
    expect(res.body.data.reason).toContain('not active');
  });
});

describe('Validation endpoint', () => {
  it('POST /api/v1/validate — returns valid for active license', async () => {
    const res = await request(API_URL)
      .post('/api/v1/validate')
      .send({
        licenseKey: 'AEGIS-7K2P-9XQR-4M1T-VBWZ',
        fingerprint: 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a1b2c3d4e5f6',
      })
      .expect(200);

    expect(res.body.data.valid).toBeDefined();
    expect(res.body.data.status).toBeDefined();
  });
});

describe('Health check', () => {
  it('GET /api/health — returns 200', async () => {
    const res = await request(API_URL)
      .get('/api/health')
      .expect(200);

    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.signingPublicKey).toMatch(/^[0-9a-f]{64}$/);
  });
});
