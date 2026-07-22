import { z } from 'zod';
import { NextResponse } from 'next/server';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getIdempotentResponse, storeIdempotentResponse, getClientIp, getUserAgent } from '@/lib/api-middleware';
import { signLicenseCertificate, getSigningPublicKeyHex } from '@/lib/signing';
import { licenses, machines, policies, customers, products, auditLogs } from '@/lib/mock-data';

/**
 * POST /api/v1/licenses/activate
 *
 * Per master spec §9.2 — activate a license against a hashed hardware fingerprint.
 * Returns a cryptographically signed offline certificate (Ed25519 / EdDSA).
 */

const ActivateSchema = z.object({
  licenseKey: z.string().regex(/^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/, 'Invalid license key format'),
  fingerprint: z.string().regex(/^sha256:[0-9a-f]{64}/, 'Fingerprint must be sha256:<64 hex chars>'),
  machineName: z.string().min(1).max(128),
  os: z.string().min(1).max(64),
  appVersion: z.string().min(1).max(32),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const userAgent = getUserAgent(request.headers);

  // Rate limiting
  const rlConfig = getRateLimitConfig('POST', '/v1/licenses/activate');
  const rl = checkRateLimit(`rl:activate:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  // Idempotency
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey) {
    const cached = getIdempotentResponse(`activate:${idempotencyKey}`);
    if (cached) {
      const res = NextResponse.json(cached.body, { status: cached.status });
      res.headers.set('X-Idempotent-Replay', 'true');
      res.headers.set('X-Request-Id', requestId);
      return res;
    }
  }

  // Parse + validate
  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Request body is not valid JSON', { requestId });
  }
  const parsed = ActivateSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }
  const { licenseKey, fingerprint, machineName, os, appVersion } = parsed.data;

  // Business logic
  const license = licenses.find((l) => l.key === licenseKey);
  // SECURITY: Don't echo the license key back in the error message —
  // prevents information disclosure / key enumeration.
  if (!license) return apiError('NOT_FOUND', 'License not found', { requestId });

  if (license.status === 'BANNED') return apiError('LICENSE_BANNED', 'This license has been banned for tamper violations', { requestId });
  if (license.status === 'REVOKED') return apiError('LICENSE_REVOKED', 'This license has been revoked', { requestId });
  if (license.status === 'SUSPENDED') return apiError('LICENSE_SUSPENDED', 'This license is suspended', { requestId });
  if (license.status === 'EXPIRED') return apiError('LICENSE_EXPIRED', 'This license has expired', { requestId });

  const policy = policies.find((p) => p.id === license.policyId);
  const maxActivations = policy?.maxActivations ?? 1;
  const existingMachines = machines.filter((m) => m.licenseId === license.id && !m.deactivatedAt && m.fingerprint !== fingerprint);
  const alreadyActivated = machines.some((m) => m.licenseId === license.id && m.fingerprint === fingerprint && !m.deactivatedAt);

  if (!alreadyActivated && existingMachines.length >= maxActivations) {
    return apiError('MAX_ACTIVATIONS_REACHED', `All ${maxActivations} seats are in use`, { requestId, details: { maxActivations, currentActivations: existingMachines.length } });
  }

  // Sign the certificate
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = license.expiresAt ? Math.floor(new Date(license.expiresAt).getTime() / 1000) : now + 365 * 86_400;
  const certificate = signLicenseCertificate({
    iss: 'https://api.aegis-demo.io', sub: license.id, cust: license.customerId,
    fp: fingerprint, ent: license.entitlements, iat: now, exp: expiresAt, nonce: crypto.randomUUID(),
  });

  const customer = customers.find((c) => c.id === license.customerId);
  const product = products.find((p) => p.id === license.productId);

  const responseBody = {
    activationId: `act_${crypto.randomUUID().slice(0, 12)}`,
    certificate,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
    entitlements: license.entitlements,
    nextHeartbeatBy: new Date((now + (policy?.heartbeatHours ?? 24) * 3600) * 1000).toISOString(),
    // SECURITY: Don't leak customer email — only return product name.
    license: { id: license.id, key: license.key, status: license.status, product: product?.name },
    signingPublicKey: getSigningPublicKeyHex(),
  };

  // Audit log
  auditLogs.unshift({
    id: `aud_${crypto.randomUUID().slice(0, 12)}`, actorId: 'usr_system', actor: 'system:activate',
    action: 'machine.activated', targetType: 'Machine',
    targetId: `mch_${crypto.randomUUID().slice(0, 12)}`, targetLabel: machineName, ip,
    metadata: { licenseId: license.id, fingerprint: fingerprint.slice(0, 16) + '...', os, appVersion, userAgent, requestId },
    createdAt: new Date().toISOString(),
  });

  if (idempotencyKey) storeIdempotentResponse(`activate:${idempotencyKey}`, 200, responseBody);

  const res = apiSuccess(responseBody, { requestId });
  res.headers.set('X-RateLimit-Limit', String(rlConfig.limit));
  res.headers.set('X-RateLimit-Remaining', String(rl.remaining));
  return res;
}
