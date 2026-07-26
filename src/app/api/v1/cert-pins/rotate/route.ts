import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * POST /api/v1/cert-pins/rotate
 * Promotes a staged pin to active + retires the previously-active pin.
 *
 * Per §8.3: "Pin rotation must be staged → promoted → retired, never deleted.
 * The SDK should accept both staged + active pins during the overlap window."
 */
export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'certpins:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { newPinId } = body as { newPinId: string };
  if (!newPinId) return apiError('VALIDATION_ERROR', 'Missing newPinId', { requestId });

  const newPin = await db.certificatePin.findUnique({ where: { id: newPinId } });
  if (!newPin || newPin.status !== 'staged') {
    return apiError('VALIDATION_ERROR', 'Pin not found or not in staged state', { requestId });
  }

  const result = await db.$transaction(async (tx) => {
    // Retire the currently-active pin
    const current = await tx.certificatePin.findFirst({ where: { organizationId: newPin.organizationId, status: 'active' } });
    if (current) {
      await tx.certificatePin.update({ where: { id: current.id }, data: { status: 'retired' } });
    }
    // Promote the new pin
    const promoted = await tx.certificatePin.update({
      where: { id: newPinId },
      data: { status: 'active', rotatedFrom: current?.publicKeyHash ?? null },
    });
    return { promoted, retired: current };
  });

  await db.auditLog.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'certpin.rotate',
      targetType: 'CertificatePin',
      targetId: newPinId,
      targetLabel: newPin.label,
      ip: null,
      metadata: JSON.stringify({
        promoted: newPin.label,
        retired: result.retired?.label ?? null,
      }),
    },
  });

  return apiSuccess(result, { requestId });
}
