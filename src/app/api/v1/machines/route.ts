import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/machines
 * Returns machines with license + customer info, paginated + filtered.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: "machines:read" });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const lockState = url.searchParams.get('lockState');
  const q = url.searchParams.get('q');

  const where = {
    ...(lockState && lockState !== 'ALL' ? { lockState } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q } },
            { os: { contains: q } },
            { fingerprint: { contains: q } },
            { license: { customer: { email: { contains: q } } } },
            { license: { customer: { name: { contains: q } } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    db.machine.count({ where }),
    db.machine.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { lastSeenAt: 'desc' },
      include: {
        license: {
          select: {
            key: true,
            customer: { select: { name: true, email: true } },
          },
        },
      },
    }),
  ]);

  const machines = rows.map((m) => ({
    ...m,
    licenseKey: m.license?.key ?? null,
    customerName: m.license?.customer?.name ?? null,
    customerEmail: m.license?.customer?.email ?? null,
  }));

  return apiSuccess(
    { machines },
    { requestId, total, page, pageSize: limit },
  );
}
