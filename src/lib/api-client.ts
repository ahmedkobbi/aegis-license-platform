/**
 * Typed API client — wraps fetch with Zod validation, automatic error
 * extraction, idempotency-key generation, and TanStack Query hooks.
 *
 * Per master spec §8.7: "REST API, fully documented via OpenAPI 3.1,
 * versioned (/v1/...). API-key auth (scoped, rotatable, rate-limited) for
 * server-to-server calls; user JWTs for portal/desktop end-user calls."
 *
 * Every mutating call auto-generates an Idempotency-Key (UUID) if one
 * isn't provided — per §10: "Idempotency-Key support on every mutating
 * endpoint."
 */

import { z, type ZodSchema } from 'zod';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;
  readonly retryAfter?: number;

  constructor(code: string, message: string, status: number, opts?: { requestId?: string; details?: Record<string, unknown>; retryAfter?: number }) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    if (opts?.requestId) this.requestId = opts.requestId;
    if (opts?.details) this.details = opts.details;
    if (opts?.retryAfter !== undefined) this.retryAfter = opts.retryAfter;
  }

  get retryable(): boolean {
    return this.status === 429 || this.status >= 500;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  schema?: ZodSchema;
  idempotencyKey?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

const BASE_PATH = '/api/v1';

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, schema, idempotencyKey, signal, headers: extraHeaders } = options;

  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...extraHeaders,
  };

  // Auto-generate Idempotency-Key for every mutating request (per §10).
  if (idempotencyKey) {
    headers['idempotency-key'] = idempotencyKey;
  } else if (method !== 'GET') {
    headers['idempotency-key'] = crypto.randomUUID();
  }

  // CSRF: attach the double-submit token header on all mutating requests.
  if (method !== 'GET' && typeof document !== 'undefined') {
    const csrfMatch = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]+)/);
    if (csrfMatch?.[1]) {
      headers['x-csrf-token'] = csrfMatch[1];
    }
  }

  const res = await fetch(`${BASE_PATH}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const json = await res.json().catch(() => ({})) as { data?: unknown; error?: { code: string; message: string; details?: Record<string, unknown>; requestId?: string } };

  if (!res.ok) {
    const err = json.error;
    if (err) {
      throw new ApiClientError(
        err.code,
        err.message,
        res.status,
        { requestId: err.requestId, details: err.details, retryAfter: Number(res.headers.get('retry-after')) || undefined }
      );
    }
    throw new ApiClientError('UNKNOWN', `Request failed with status ${res.status}`, res.status);
  }

  const data = json.data as T;
  if (schema) {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      throw new ApiClientError('RESPONSE_VALIDATION_ERROR', 'Response did not match expected schema', 500, {
        details: { issues: parsed.error.issues },
      });
    }
    return parsed.data as T;
  }
  return data as T;
}

// ── Schemas ────────────────────────────────────────────────────────────

export const ActivationResponseSchema = z.object({
  activationId: z.string(),
  certificate: z.string(),
  expiresAt: z.string(),
  entitlements: z.object({
    seats: z.number().optional(),
    features: z.array(z.string()).optional(),
    limits: z.record(z.string(), z.number()).optional(),
  }),
  nextHeartbeatBy: z.string(),
  license: z.object({
    id: z.string(),
    key: z.string(),
    status: z.string(),
    product: z.string().optional(),
    customer: z.string().optional(),
  }),
  signingPublicKey: z.string(),
});

export const HeartbeatResponseSchema = z.object({
  certificate: z.string().nullable(),
  expiresAt: z.string().nullable(),
  nextHeartbeatBy: z.string(),
  pendingCommand: z.unknown().nullable(),
  licenseStatus: z.string(),
  entitlements: z.unknown(),
});

// ── API surface ────────────────────────────────────────────────────────

export const api = {
  // Health
  health: () => request<{ status: string; signingPublicKey: string }>('/health', {}).catch(() => null),

  // Licenses
  activate: (body: { licenseKey: string; fingerprint: string; machineName: string; os: string; appVersion: string }, idempotencyKey?: string) =>
    request('/licenses/activate', { method: 'POST', body, schema: ActivationResponseSchema, idempotencyKey }),

  heartbeat: (body: { certificate: string; fingerprint: string }) =>
    request('/licenses/heartbeat', { method: 'POST', body, schema: HeartbeatResponseSchema }),

  deactivate: (body: { fingerprint: string }) =>
    request('/licenses/deactivate', { method: 'POST', body }),

  // Admin — machines
  issueCommand: (machineId: string, body: { type: 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT'; reason: string; requiresDualControl?: boolean }) =>
    request(`/admin/machines/${machineId}/commands`, { method: 'POST', body }),
};

export type ActivationResponse = z.infer<typeof ActivationResponseSchema>;
export type HeartbeatResponse = z.infer<typeof HeartbeatResponseSchema>;
