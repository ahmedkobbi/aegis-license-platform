/**
 * k6 Load Test — License Activation + Heartbeat
 *
 * Tests the full SDK lifecycle: activate → heartbeat → deactivate
 *
 * Run:
 *   k6 run tests/load/activation-flow.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

const activationErrors = new Rate('activation_errors');
const heartbeatErrors = new Rate('heartbeat_errors');
const successfulActivations = new Counter('successful_activations');

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    'activation_errors': ['rate<0.10'],
    'heartbeat_errors': ['rate<0.05'],
    'http_req_duration': ['p(95)<300'],
  },
};

const LICENSE_KEY = 'AEGIS-7K2P-9XQR-4M1T-VBWZ';

export default function () {
  const fingerprint = `sha256:${__VU.toString(16).padStart(64, '0')}`;
  const machineName = `k6-load-test-${__VU}-${__ITER}`;
  const idempotencyKey = `k6-${__VU}-${__ITER}`;

  // ── 1. Activate ──────────────────────────────────────────────────────
  const activateRes = http.post(
    `${BASE_URL}/api/v1/licenses/activate`,
    JSON.stringify({
      licenseKey: LICENSE_KEY,
      fingerprint,
      machineName,
      os: 'k6-load-test',
      appVersion: '1.0.0',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
    },
  );

  const activated = check(activateRes, {
    'activate status 200 or 409': (r) => r.status === 200 || r.status === 409,
  });

  activationErrors.add(!activated);

  if (activateRes.status === 200) {
    successfulActivations.add(1);

    // ── 2. Heartbeat ───────────────────────────────────────────────────
    const body = JSON.parse(activateRes.body);
    const certificate = body.data?.certificate;

    if (certificate) {
      const heartbeatRes = http.post(
        `${BASE_URL}/api/v1/licenses/heartbeat`,
        JSON.stringify({ certificate, fingerprint }),
        { headers: { 'Content-Type': 'application/json' } },
      );

      const heartbeatOk = check(heartbeatRes, {
        'heartbeat status 200': (r) => r.status === 200,
      });

      heartbeatErrors.add(!heartbeatOk);
    }

    // ── 3. Deactivate ──────────────────────────────────────────────────
    http.post(
      `${BASE_URL}/api/v1/licenses/deactivate`,
      JSON.stringify({ fingerprint, licenseKey: LICENSE_KEY }),
      { headers: { 'Content-Type': 'application/json' } },
    );
  }

  sleep(0.5);
}
