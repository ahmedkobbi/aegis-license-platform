import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/portal/licenses
 *
 * Customer-scoped license list. The `customerId` comes from the session
 * — never from the query string. Supports pagination + status filter.
 *
 * SECURITY: same pattern as /portal/dashboard — requireAuth with
 * role:['CUSTOMER'], then read customerId from the session. Server-side
 * scoping via `where: { customerId }`.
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
  const status = url.searchParams.get('status');
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;

  const where = {
    customerId,
    ...(status && status !== 'ALL' ? { status } : {}),
  };

  const [total, rows] = await Promise.all([
    db.license.count({ where }),
    db.license.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        key: true,
        status: true,
        issuedAt: true,
        expiresAt: true,
        entitlements: true,
        certificate: true,
        product: { select: { name: true, slug: true } },
        policy: { select: { name: true, type: true, maxActivations: true, heartbeatHours: true } },
        _count: { select: { machines: true } },
      },
    }),
  ]);

  return apiSuccess(
    {
      licenses: rows.map((l) => ({
        ...l,
        issuedAt: l.issuedAt.toISOString(),
        expiresAt: l.expiresAt?.toISOString() ?? null,
        productName: l.product.name,
        productSlug: l.product.slug,
        policyName: l.policy.name,
        policyType: l.policy.type,
        maxActivations: l.policy.maxActivations,
        heartbeatHours: l.policy.heartbeatHours,
        machineCount: l._count.machines,
        entitlements: l.entitlements ? JSON.parse(l.entitlements) : null,
      })),
    },
    { requestId, total, page, pageSize: limit },
  );
}
