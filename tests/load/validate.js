/**
 * k6 Load Test — License Validation Endpoint
 *
 * Tests the hottest path: POST /api/v1/validate
 *
 * Per master spec §11: "p95 < 150ms on /validate and /heartbeat
 * under load (these are your hottest paths)."
 *
 * Run:
 *   k6 run tests/load/validate.js
 *
 * With ramp-up:
 *   k6 run --vus 100 --duration 60s tests/load/validate.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Custom metrics
const validationLatency = new Trend('validation_latency', true);
const errorRate = new Rate('errors');

// Test options — ramp from 10 to 200 VUs over 2 minutes
export const options = {
  stages: [
    { duration: '30s', target: 10 },   // ramp up to 10 VUs
    { duration: '1m', target: 50 },    // ramp up to 50 VUs
    { duration: '1m', target: 100 },   // ramp up to 100 VUs
    { duration: '30s', target: 200 },  // spike to 200 VUs
    { duration: '30s', target: 0 },    // ramp down
  ],
  thresholds: {
    // p95 must be under 150ms per master spec
    'validation_latency': ['p(95)<150'],
    'errors': ['rate<0.05'],  // error rate must be under 5%
    'http_req_duration': ['p(95)<200'],
  },
};

const LICENSE_KEY = 'AEGIS-7K2P-9XQR-4M1T-VBWZ';
const FINGERPRINT = 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6a9b0c1d2e3f4a5';

export default function () {
  const res = http.post(
    `${BASE_URL}/api/v1/validate`,
    JSON.stringify({ licenseKey: LICENSE_KEY, fingerprint: FINGERPRINT }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  const ok = check(res, {
    'status is 200 or 429': (r) => r.status === 200 || r.status === 429,
    'response has valid field': (r) => {
      try { return 'valid' in JSON.parse(r.body).data; } catch { return false; }
    },
  });

  errorRate.add(!ok);

  if (res.status === 200) {
    validationLatency.add(res.timings.duration);
  }

  sleep(0.1); // small delay between requests
}
