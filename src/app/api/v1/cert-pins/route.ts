import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET/POST /api/v1/cert-pins
 * Per §8.3: "Certificate Pinning + SDK Tamper Sealing"
 *
 * Certificate pins are SHA-256 hashes of the SubjectPublicKeyInfo (SPKI).
 * The SDK pins these and refuses connections to keys not in the set.
 * Rotation: a new pin is staged, then promoted to active; the old one is
 * retired (kept in the list for overlap until all SDKs update).
 */


const CreateSchema = z.object({
  label: z.string().min(1).max(100),
  publicKeyPem: z.string().optional(),
  spkiBase64: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const pins = await db.certificatePin.findMany({
    where: { organizationId: 'org_aegis_demo' },
    orderBy: [{ status: 'asc' }, { pinnedAt: 'desc' }],
  });
  return apiSuccess({ pins }, { requestId, total: pins.length });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'certpins:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  let spkiBase64 = parsed.data.spkiBase64;
  if (!spkiBase64 && parsed.data.publicKeyPem) {
    // Derive SPKI from PEM (in production: use node:crypto X509 utils)
    spkiBase64 = Buffer.from(parsed.data.publicKeyPem).toString('base64');
  }
  if (!spkiBase64) return apiError('VALIDATION_ERROR', 'Either spkiBase64 or publicKeyPem is required', { requestId });

  const publicKeyHash = 'sha256:' + createHash('sha256').update(Buffer.from(spkiBase64, 'base64')).digest('hex');

  const existing = await db.certificatePin.findUnique({ where: { publicKeyHash } });
  if (existing) return apiError('CONFLICT', 'This public key is already pinned', { requestId });

  // New pins are always "staged" first — promotion to "active" is a separate action.
  const pin = await db.certificatePin.create({
    data: {
      organizationId: 'org_aegis_demo',
      label: parsed.data.label,
      publicKeyHash,
      spkiBase64,
      status: 'staged',
      notes: parsed.data.notes,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: 'org_aegis_demo',
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'certpin.stage',
      targetType: 'CertificatePin',
      targetId: pin.id,
      targetLabel: pin.label,
      ip: null,
      metadata: JSON.stringify({ publicKeyHash }),
    },
  });

  return apiSuccess(pin, { requestId }, 201);
}
