/**
 * k6 load test — per master spec §12 + §11:
 *   "p95 < 150ms on /validate and /heartbeat under load."
 *
 * Run: k6 run tests/load/validate.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const validateLatency = new Trend('validate_latency');
const errorRate = new Rate('errors');

export const options = {
  scenarios: {
    validate_load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 50 },
        { duration: '1m', target: 200 },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    validate_latency: ['p(95)<150'],
    errors: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const LICENSE_KEY = 'AEGIS-7K2P-9XQR-4M1T-VBWZ';
const FINGERPRINT = 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a1b2c3d4e5f6';

export default function () {
  const res = http.post(`${BASE_URL}/api/v1/validate`, JSON.stringify({
    licenseKey: LICENSE_KEY,
    fingerprint: FINGERPRINT,
  }), { headers: { 'content-type': 'application/json' } });

  validateLatency.add(res.timings.duration);

  check(res, {
    'validate status 200': (r) => r.status === 200,
    'validate has valid field': (r) => r.json('data.valid') !== undefined,
  });

  errorRate.add(res.status !== 200);
  sleep(0.1);
}
