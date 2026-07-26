import { z } from 'zod';
import { NextResponse } from 'next/server';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getIdempotentResponse, storeIdempotentResponse, getClientIp, getUserAgent } from '@/lib/api-middleware';
import { signLicenseCertificate, getSigningPublicKeyHex } from '@/lib/signing';
import { db } from '@/lib/db';
import { getOrgIdFromAuth } from '@/lib/tenant';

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

  const rlConfig = getRateLimitConfig('POST', '/v1/licenses/activate');
  const rl = await checkRateLimit(`rl:activate:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Request body is not valid JSON', { requestId });
  }
  const parsed = ActivateSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );
  }
  const { licenseKey, fingerprint, machineName, os, appVersion } = parsed.data;

  // Load license + policy + product in a single round-trip.
  const license = await db.license.findUnique({
    where: { key: licenseKey },
    include: {
      policy: true,
      product: { select: { name: true } },
    },
  });
  // SECURITY: Don't echo the license key back in the error message —
  // prevents information disclosure / key enumeration.
  if (!license) return apiError('NOT_FOUND', 'License not found', { requestId });

  if (license.status === 'BANNED') return apiError('LICENSE_BANNED', 'This license has been banned for tamper violations', { requestId });
  if (license.status === 'REVOKED') return apiError('LICENSE_REVOKED', 'This license has been revoked', { requestId });
  if (license.status === 'SUSPENDED') return apiError('LICENSE_SUSPENDED', 'This license is suspended', { requestId });
  if (license.status === 'EXPIRED') return apiError('LICENSE_EXPIRED', 'This license has expired', { requestId });

  const policy = license.policy;
  const maxActivations = policy?.maxActivations ?? 1;

  // Check existing activations (excluding this fingerprint).
  const existingMachines = await db.machine.findMany({
    where: {
      licenseId: license.id,
      deactivatedAt: null,
      fingerprint: { not: fingerprint },
    },
    select: { id: true },
  });
  const alreadyActivated = await db.machine.findFirst({
    where: { licenseId: license.id, fingerprint, deactivatedAt: null },
    select: { id: true },
  });

  if (!alreadyActivated && existingMachines.length >= maxActivations) {
    return apiError('MAX_ACTIVATIONS_REACHED', `All ${maxActivations} seats are in use`, {
      requestId,
      details: { maxActivations, currentActivations: existingMachines.length },
    });
  }

  // Upsert the machine record (idempotent for repeat activations).
  const machine = await db.machine.upsert({
    where: { licenseId_fingerprint: { licenseId: license.id, fingerprint } },
    update: {
      name: machineName,
      os,
      appVersion,
      lastSeenAt: new Date(),
      deactivatedAt: null,
    },
    create: {
      licenseId: license.id,
      fingerprint,
      name: machineName,
      os,
      appVersion,
      activatedAt: new Date(),
      lastSeenAt: new Date(),
      lockState: 'NORMAL',
    },
  });

  // Sign the certificate.
  const entitlements = license.entitlements ? JSON.parse(license.entitlements) : {};
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = license.expiresAt ? Math.floor(license.expiresAt.getTime() / 1000) : now + 365 * 86_400;
  const certificate = signLicenseCertificate({
    iss: 'https://api.aegis-demo.io',
    sub: license.id,
    cust: license.customerId,
    fp: fingerprint,
    ent: entitlements,
    iat: now,
    exp: expiresAt,
    nonce: crypto.randomUUID(),
  });

  // Persist the certificate on the license row (for revocation tracking).
  await db.license.update({
    where: { id: license.id },
    data: { certificate },
  });

  const responseBody = {
    activationId: `act_${crypto.randomUUID().slice(0, 12)}`,
    certificate,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
    entitlements,
    nextHeartbeatBy: new Date((now + (policy?.heartbeatHours ?? 24) * 3600) * 1000).toISOString(),
    license: { id: license.id, key: license.key, status: license.status, product: license.product?.name },
    signingPublicKey: getSigningPublicKeyHex(),
  };

  // Audit log — append-only.
  await db.auditLog.create({
    data: {
      organizationId: 'org_aegis_demo',
      actorId: 'usr_system',
      actorName: 'system:activate',
      action: 'machine.activated',
      targetType: 'Machine',
      targetId: machine.id,
      targetLabel: machineName,
      ip,
      metadata: JSON.stringify({
        licenseId: license.id,
        fingerprint: fingerprint.slice(0, 16) + '...',
        os,
        appVersion,
        userAgent,
        requestId,
      }),
    },
  });

  if (idempotencyKey) storeIdempotentResponse(`activate:${idempotencyKey}`, 200, responseBody);

  const res = apiSuccess(responseBody, { requestId });
  res.headers.set('X-RateLimit-Limit', String(rlConfig.limit));
  res.headers.set('X-RateLimit-Remaining', String(rl.remaining));
  return res;
}
