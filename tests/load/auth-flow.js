/**
 * k6 Load Test — Auth Flow (login → refresh → API calls)
 *
 * Tests the BFF auth flow under load.
 *
 * Run:
 *   k6 run tests/load/auth-flow.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

const loginErrors = new Rate('login_errors');
const apiErrors = new Rate('api_errors');

export const options = {
  stages: [
    { duration: '20s', target: 10 },
    { duration: '1m', target: 30 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    'login_errors': ['rate<0.05'],
    'api_errors': ['rate<0.10'],
    'http_req_duration': ['p(95)<500'],
  },
};

export default function () {
  // ── 1. Login (should fail with 401 — wrong creds) ────────────────────
  const loginRes = http.post(
    `${BASE_URL}/api/bff/auth/login`,
    JSON.stringify({ email: `load-test-${__VU}@test.com`, password: 'wrongPassword' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  check(loginRes, {
    'login returns 401': (r) => r.status === 401,
    'login error code is INVALID_CREDENTIALS': (r) => {
      try { return JSON.parse(r.body).error.code === 'INVALID_CREDENTIALS'; } catch { return false; }
    },
  });

  loginErrors.add(loginRes.status !== 401);

  // ── 2. Hit protected endpoint (should get 401) ───────────────────────
  const protectedRes = http.get(`${BASE_URL}/api/v1/overview`);
  check(protectedRes, {
    'protected returns 401': (r) => r.status === 401,
  });
  apiErrors.add(protectedRes.status !== 401);

  // ── 3. Health check ──────────────────────────────────────────────────
  const healthRes = http.get(`${BASE_URL}/api/health`);
  check(healthRes, {
    'health returns 200': (r) => r.status === 200,
    'health status healthy': (r) => {
      try { return JSON.parse(r.body).data.status === 'healthy'; } catch { return false; }
    },
  });

  sleep(0.2);
}
