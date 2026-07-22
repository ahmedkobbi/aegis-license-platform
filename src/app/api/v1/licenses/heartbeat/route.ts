import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getClientIp } from '@/lib/api-middleware';
import { signLicenseCertificate } from '@/lib/signing';
import { licenses, machines, policies, deviceCommands, auditLogs } from '@/lib/mock-data';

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
  const rl = checkRateLimit(`rl:heartbeat:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = HeartbeatSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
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

  const license = licenses.find((l) => l.id === payload.sub);
  if (!license) return apiError('NOT_FOUND', 'License not found', { requestId });

  // Check license state — revoked/suspended licenses are reflected here.
  if (license.status === 'REVOKED') return apiError('LICENSE_REVOKED', 'License has been revoked', { requestId, details: { code: 'LICENSE_REVOKED' } });
  if (license.status === 'SUSPENDED') return apiError('LICENSE_SUSPENDED', 'License is suspended', { requestId, details: { code: 'LICENSE_SUSPENDED' } });
  if (license.status === 'BANNED') return apiError('LICENSE_BANNED', 'License is banned', { requestId, details: { code: 'LICENSE_BANNED' } });

  // Find the machine, update lastSeenAt.
  const machine = machines.find((m) => m.licenseId === license.id && m.fingerprint === parsed.data.fingerprint);
  if (machine) {
    machine.lastSeenAt = new Date().toISOString();
  }

  // Check for pending commands (LOCK/WIPE/UNLOCK/FORCE_HEARTBEAT).
  const pendingCommands = deviceCommands.filter(
    (c) => c.machineId === machine?.id && c.status === 'PENDING'
  );

  // Issue a refreshed certificate (new exp, new nonce — defeats replay).
  const policy = policies.find((p) => p.id === license.policyId);
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = license.expiresAt
    ? Math.floor(new Date(license.expiresAt).getTime() / 1000)
    : now + 365 * 86_400;
  const refreshedCertificate = signLicenseCertificate({
    iss: 'https://api.aegis-demo.io', sub: license.id, cust: license.customerId,
    fp: parsed.data.fingerprint, ent: license.entitlements, iat: now, exp: expiresAt, nonce: crypto.randomUUID(),
  });

  // Audit
  auditLogs.unshift({
    id: `aud_${crypto.randomUUID().slice(0, 12)}`, actorId: 'usr_system', actor: 'system:heartbeat',
    action: 'machine.heartbeat', targetType: 'Machine', targetId: machine?.id ?? 'unknown', targetLabel: machine?.name ?? 'unknown', ip,
    metadata: { licenseId: license.id, requestId, pendingCommands: pendingCommands.length },
    createdAt: new Date().toISOString(),
  });

  return apiSuccess({
    certificate: refreshedCertificate,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
    nextHeartbeatBy: new Date((now + (policy?.heartbeatHours ?? 24) * 3600) * 1000).toISOString(),
    pendingCommand: pendingCommands[0] ?? null,
    licenseStatus: license.status,
    entitlements: license.entitlements,
  }, { requestId });
}
