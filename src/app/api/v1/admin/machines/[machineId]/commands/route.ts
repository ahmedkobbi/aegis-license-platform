import { z } from 'zod';
import { NextResponse } from 'next/server';
import { apiSuccess, apiError, apiValidationError, generateRequestId, type ApiError } from '@/lib/api-response';
import { getClientIp } from '@/lib/api-middleware';
import { machines, deviceCommands, auditLogs } from '@/lib/mock-data';

/**
 * POST /api/v1/admin/machines/:machineId/commands
 *
 * Per master spec §9.4 — issue a remote command (LOCK / UNLOCK /
 * WIPE_LICENSE / FORCE_HEARTBEAT).
 *
 * WIPE_LICENSE requires explicit admin action (dual control by default) —
 * per master spec §10: "WIPE_LICENSE commands require an explicit admin
 * action (dual control if your team wants it) — never triggered directly
 * by an automated heuristic with no human in the loop."
 */

const CommandSchema = z.object({
  type: z.enum(['LOCK', 'UNLOCK', 'WIPE_LICENSE', 'FORCE_HEARTBEAT']),
  reason: z.string().min(1).max(500),
  requiresDualControl: z.boolean().optional().default(false),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ machineId: string }> }
) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const { machineId } = await params;

  const machine = machines.find((m) => m.id === machineId);
  if (!machine) {
    return apiError('NOT_FOUND', `Machine ${machineId} not found`, { requestId });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CommandSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }
  const { type, reason, requiresDualControl } = parsed.data;

  // WIPE_LICENSE default — require dual control unless explicitly opted out.
  const effectiveDualControl = type === 'WIPE_LICENSE' ? true : requiresDualControl;

  // Create the command.
  const command = {
    id: `cmd_${crypto.randomUUID().slice(0, 12)}`,
    machineId,
    type,
    reason,
    issuedByUserId: 'usr_owner_001',
    issuedBy: 'Avery Chen',
    requiresDualControl: effectiveDualControl,
    approvedByUserId: effectiveDualControl ? null : 'usr_owner_001',
    issuedAt: new Date().toISOString(),
    acknowledgedAt: null,
    status: effectiveDualControl ? 'PENDING' as const : 'PENDING' as const,
  };

  deviceCommands.unshift(command);

  // Update machine lock state immediately for LOCK/WIPE (the SDK picks it up
  // on next heartbeat; for instant push, wire up the WebSocket/SSE channel).
  if (type === 'LOCK') machine.lockState = 'LOCKED';
  if (type === 'UNLOCK') machine.lockState = 'NORMAL';
  if (type === 'WIPE_LICENSE') machine.lockState = 'WIPED';

  // Audit log — every LOCK/WIPE is fully audit-logged per §8.12.
  auditLogs.unshift({
    id: `aud_${crypto.randomUUID().slice(0, 12)}`,
    actorId: 'usr_owner_001',
    actor: 'Avery Chen',
    action: `machine.${type.toLowerCase()}`,
    targetType: 'Machine',
    targetId: machineId,
    targetLabel: machine.name ?? machineId,
    ip,
    metadata: {
      reason,
      commandId: command.id,
      dualControl: effectiveDualControl,
      approvedBy: effectiveDualControl ? null : 'usr_owner_001',
      requestId,
    },
    createdAt: new Date().toISOString(),
  });

  return apiSuccess({
    command,
    machineLockState: machine.lockState,
    message: effectiveDualControl
      ? 'Command queued — awaiting second admin approval'
      : 'Command queued — will be delivered on next heartbeat or instant push',
  }, { requestId });
}
