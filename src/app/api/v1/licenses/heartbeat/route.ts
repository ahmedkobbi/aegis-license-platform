import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getClientIp } from '@/lib/api-middleware';
import { signLicenseCertificate } from '@/lib/signing';
import { db } from '@/lib/db';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * POST /api/v1/licenses/heartbeat
 *
 * Per master spec §9.2 — periodic re-validation. Server checks for
 * revocation/suspension/entitlement changes, returns a refreshed certificate.
 * Remote commands (LOCK/WIPE) are attached to the response if any are pending.
 */

const HeartbeatSchema = z.object({
  certificate: z.string().min(1),
  fingerprint: z.string().regex(/^sha256:[0-9a-f]{64}/),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rlConfig = getRateLimitConfig('POST', '/v1/licenses/heartbeat');
  const rl = await checkRateLimit(`rl:heartbeat:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = HeartbeatSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );
  }

  // Decode the certificate payload (without verifying — verification is the SDK's job).
  const parts = parsed.data.certificate.split('.');
  if (parts.length !== 3) return apiError('VALIDATION_ERROR', 'Malformed certificate', { requestId });
  let payload: { sub: string; fp: string; exp: number };
  try {
    payload = JSON.parse(Buffer.from(parts[1]!, 'base64').toString('utf-8'));
  } catch {
    return apiError('VALIDATION_ERROR', 'Could not decode certificate payload', { requestId });
  }

  const license = await db.license.findUnique({
    where: { id: payload.sub },
    include: { policy: true },
  });
  if (!license) return apiError('NOT_FOUND', 'License not found', { requestId });

  // Check license state — revoked/suspended licenses are reflected here.
  if (license.status === 'REVOKED') return apiError('LICENSE_REVOKED', 'License has been revoked', { requestId, details: { code: 'LICENSE_REVOKED' } });
  if (license.status === 'SUSPENDED') return apiError('LICENSE_SUSPENDED', 'License is suspended', { requestId, details: { code: 'LICENSE_SUSPENDED' } });
  if (license.status === 'BANNED') return apiError('LICENSE_BANNED', 'License is banned', { requestId, details: { code: 'LICENSE_BANNED' } });

  // Find the machine, update lastSeenAt.
  const machine = await db.machine.findFirst({
    where: { licenseId: license.id, fingerprint: parsed.data.fingerprint },
  });
  if (machine) {
    await db.machine.update({
      where: { id: machine.id },
      data: { lastSeenAt: new Date() },
    });
  }

  // Check for pending commands (LOCK/WIPE/UNLOCK/FORCE_HEARTBEAT).
  const pendingCommands = machine
    ? await db.deviceCommand.findMany({
        where: { machineId: machine.id, status: 'PENDING' },
        orderBy: { issuedAt: 'asc' },
      })
    : [];

  // Issue a refreshed certificate (new exp, new nonce — defeats replay).
  const policy = license.policy;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = license.expiresAt
    ? Math.floor(license.expiresAt.getTime() / 1000)
    : now + 365 * 86_400;
  const entitlements = license.entitlements ? JSON.parse(license.entitlements) : {};
  const refreshedCertificate = signLicenseCertificate({
    iss: 'https://api.aegis-demo.io',
    sub: license.id,
    cust: license.customerId,
    fp: parsed.data.fingerprint,
    ent: entitlements,
    iat: now,
    exp: expiresAt,
    nonce: crypto.randomUUID(),
  });

  // Audit
  await db.auditLog.create({
    data: {
      organizationId: 'org_aegis_demo',
      actorId: 'usr_system',
      actorName: 'system:heartbeat',
      action: 'machine.heartbeat',
      targetType: 'Machine',
      targetId: machine?.id ?? 'unknown',
      targetLabel: machine?.name ?? 'unknown',
      ip,
      metadata: JSON.stringify({
        licenseId: license.id,
        requestId,
        pendingCommands: pendingCommands.length,
      }),
    },
  });

  return apiSuccess(
    {
      certificate: refreshedCertificate,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      nextHeartbeatBy: new Date((now + (policy?.heartbeatHours ?? 24) * 3600) * 1000).toISOString(),
      pendingCommand: pendingCommands[0] ?? null,
      licenseStatus: license.status,
      entitlements,
    },
    { requestId },
  );
}
