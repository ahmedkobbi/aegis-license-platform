import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/portal/machines
 *
 * Customer-scoped machine list. Scopes by `license.customerId` (join
 * through the License relation). Supports pagination + lock-state filter.
 */

export async function GET(request: Request) {
  const auth = await requireAuth(request, { role: ['CUSTOMER'] });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const customerId = auth.user!.customerId;
  if (!customerId) {
    return apiError('FORBIDDEN', 'Customer account not linked', { requestId, status: 403 });
  }

  const url = new URL(request.url);
  const lockState = url.searchParams.get('lockState');
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;

  const where = {
    license: { customerId },
    ...(lockState && lockState !== 'ALL' ? { lockState } : {}),
  };

  const [total, rows] = await Promise.all([
    db.machine.count({ where }),
    db.machine.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        fingerprint: true,
        name: true,
        os: true,
        appVersion: true,
        country: true,
        countryFlag: true,
        activatedAt: true,
        lastSeenAt: true,
        deactivatedAt: true,
        lockState: true,
        license: { select: { key: true, product: { select: { name: true } } } },
      },
    }),
  ]);

  return apiSuccess(
    {
      machines: rows.map((m) => ({
        ...m,
        activatedAt: m.activatedAt.toISOString(),
        lastSeenAt: m.lastSeenAt.toISOString(),
        deactivatedAt: m.deactivatedAt?.toISOString() ?? null,
        licenseKey: m.license.key,
        productName: m.license.product.name,
      })),
    },
    { requestId, total, page, pageSize: limit },
  );
}
