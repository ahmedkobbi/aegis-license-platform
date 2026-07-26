import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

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
  { params }: { params: Promise<{ machineId: string }> },
) {
  const auth = await requireAuth(request, { scope: 'machines:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const { machineId } = await params;

  const machine = await db.machine.findUnique({ where: { id: machineId } });
  if (!machine) {
    return apiError('NOT_FOUND', `Machine ${machineId} not found`, { requestId });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CommandSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );
  }
  const { type, reason, requiresDualControl } = parsed.data;

  const effectiveDualControl = type === 'WIPE_LICENSE' ? true : requiresDualControl;

  const command = await db.deviceCommand.create({
    data: {
      machineId,
      type,
      reason,
      issuedByUserId: 'usr_owner_001',
      issuedByName: 'Avery Chen',
      requiresDualControl: effectiveDualControl,
      approvedByUserId: effectiveDualControl ? null : 'usr_owner_001',
      approvedByName: effectiveDualControl ? null : 'Avery Chen',
      status: 'PENDING',
      metadata: JSON.stringify({ requestId }),
    },
  });

  let newLockState = machine.lockState;
  if (type === 'LOCK') newLockState = 'LOCKED';
  if (type === 'UNLOCK') newLockState = 'NORMAL';
  if (type === 'WIPE_LICENSE') newLockState = 'WIPED';
  if (newLockState !== machine.lockState) {
    await db.machine.update({
      where: { id: machineId },
      data: { lockState: newLockState },
    });
  }

  await db.auditLog.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: `machine.${type.toLowerCase()}`,
      targetType: 'Machine',
      targetId: machineId,
      targetLabel: machine.name ?? machineId,
      ip,
      metadata: JSON.stringify({
        reason,
        commandId: command.id,
        dualControl: effectiveDualControl,
        approvedBy: effectiveDualControl ? null : 'usr_owner_001',
        requestId,
      }),
    },
  });

  return apiSuccess(
    {
      command: {
        ...command,
        issuedBy: command.issuedByName,
        metadata: command.metadata ? JSON.parse(command.metadata) : null,
      },
      machineLockState: newLockState,
      message: effectiveDualControl
        ? 'Command queued — awaiting second admin approval'
        : 'Command queued — will be delivered on next heartbeat or instant push',
    },
    { requestId },
  );
}
