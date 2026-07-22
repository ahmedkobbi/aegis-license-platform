import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getClientIp } from '@/lib/api-middleware';
import { machines, auditLogs } from '@/lib/mock-data';

/**
 * POST /api/v1/licenses/deactivate
 *
 * Free a seat. Rate-limited to prevent seat-cycling abuse
 * (per master spec §8.3).
 */

const DeactivateSchema = z.object({
  fingerprint: z.string().regex(/^sha256:[0-9a-f]{64}/),
  licenseKey: z.string().optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rlConfig = getRateLimitConfig('POST', '/v1/licenses/deactivate');
  const rl = checkRateLimit(`rl:deactivate:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = DeactivateSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  const machine = machines.find((m) => m.fingerprint === parsed.data.fingerprint && !m.deactivatedAt);
  if (!machine) {
    // Idempotent — deactivating an already-deactivated machine is a 200, not a 404.
    return apiSuccess({ deactivated: false, reason: 'Machine was not active' }, { requestId });
  }

  machine.deactivatedAt = new Date().toISOString();

  auditLogs.unshift({
    id: `aud_${crypto.randomUUID().slice(0, 12)}`, actorId: 'usr_system', actor: 'system:deactivate',
    action: 'machine.deactivated', targetType: 'Machine', targetId: machine.id, targetLabel: machine.name ?? machine.id, ip,
    metadata: { fingerprint: parsed.data.fingerprint.slice(0, 16) + '...', requestId },
    createdAt: new Date().toISOString(),
  });

  return apiSuccess({ deactivated: true, machineId: machine.id, deactivatedAt: machine.deactivatedAt }, { requestId });
}
