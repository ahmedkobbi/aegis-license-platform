import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

const ORG_ID = 'org_aegis_demo';

const CidrSchema = z.string().regex(/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/, 'Must be valid CIDR (e.g. 203.0.113.0/24)');

const CreateSchema = z.object({
  cidr: CidrSchema,
  label: z.string().max(100).optional(),
  trusted: z.boolean().default(false),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const entries = await db.ipAllowlistEntry.findMany({
    where: { organizationId: ORG_ID },
    orderBy: { createdAt: 'desc' },
  });
  return apiSuccess({ entries }, { requestId, total: entries.length });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'ipallowlist:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const existing = await db.ipAllowlistEntry.findUnique({ where: { cidr: parsed.data.cidr } });
  if (existing) return apiError('CONFLICT', 'CIDR already in allowlist', { requestId });

  const entry = await db.ipAllowlistEntry.create({
    data: {
      organizationId: ORG_ID,
      cidr: parsed.data.cidr,
      label: parsed.data.label,
      trusted: parsed.data.trusted,
      createdBy: 'usr_owner_001',
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: ORG_ID,
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'ipallowlist.add',
      targetType: 'IpAllowlistEntry',
      targetId: entry.id,
      targetLabel: entry.cidr,
      ip: null,
      metadata: JSON.stringify({ trusted: entry.trusted }),
    },
  });

  return apiSuccess(entry, { requestId }, 201);
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(request, { scope: 'ipallowlist:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return apiError('VALIDATION_ERROR', 'Missing id', { requestId });

  await db.ipAllowlistEntry.delete({ where: { id } });
  return apiSuccess({ deleted: true }, { requestId });
}
