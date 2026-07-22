import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/audit
 * Per §8.5: "Audit log viewer with filtering by actor/action/date."
 * Returns audit log entries, paginated + filtered.
 */
export async function GET(request: Request) {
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
    organizationId: 'org_aegis_demo',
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
