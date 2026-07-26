import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET /api/v1/audit
 * Per §8.5: "Audit log viewer with filtering by actor/action/date."
 * Returns audit log entries, paginated + filtered.
 *
 * POST /api/v1/audit
 * Create an audit log entry (append-only, immutable). Used by client-side
 * actions like impersonation start/end that need to be audit-logged.
 */

const CreateSchema = z.object({
  action: z.string().min(1).max(200),
  targetType: z.string().min(1).max(100),
  targetId: z.string().min(1).max(200),
  targetLabel: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'audit:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const actor = url.searchParams.get('actor');
  const action = url.searchParams.get('action');
  const q = url.searchParams.get('q');
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  const where = {
    organizationId: getOrgIdFromAuth(auth),
    ...(actor && actor !== 'ALL' ? { actorName: { contains: actor } } : {}),
    ...(action && action !== 'ALL' ? { action: { contains: action } } : {}),
    ...(q
      ? {
          OR: [
            { actorName: { contains: q } },
            { action: { contains: q } },
            { targetType: { contains: q } },
            { targetLabel: { contains: q } },
            { ip: { contains: q } },
          ],
        }
      : {}),
    ...(from ? { createdAt: { gte: new Date(from) } } : {}),
    ...(to
      ? { createdAt: { lte: new Date(new Date(to).getTime() + 86_400_000) } }
      : {}),
  };

  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  // Deserialize metadata JSON for the client.
  const logs = rows.map((l) => ({
    ...l,
    actor: l.actorName,
    metadata: l.metadata ? JSON.parse(l.metadata) : null,
  }));

  return apiSuccess(
    { logs },
    { requestId, total, page, pageSize: limit },
  );
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'audit:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('VALIDATION_ERROR', 'Validation failed', { requestId, details: { issues: parsed.error.issues } });
  }

  const log = await db.auditLog.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: parsed.data.action,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      targetLabel: parsed.data.targetLabel ?? null,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      metadata: parsed.data.metadata ? JSON.stringify(parsed.data.metadata) : null,
    },
  });

  return apiSuccess(
    { ...log, actor: log.actorName, metadata: log.metadata ? JSON.parse(log.metadata) : null },
    { requestId },
    201,
  );
}
