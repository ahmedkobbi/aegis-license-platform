import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/wallet/transactions
 * Returns all wallet transactions, paginated + enriched with customer info.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'wallet:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const customerId = url.searchParams.get('customerId');

  const where = customerId ? { customerId } : {};

  const [total, rows] = await Promise.all([
    db.walletTransaction.count({ where }),
    db.walletTransaction.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { name: true, countryFlag: true } },
      },
    }),
  ]);

  const transactions = rows.map((t) => ({
    ...t,
    metadata: t.metadata ? JSON.parse(t.metadata) : null,
    customerName: t.customer?.name ?? null,
    customerFlag: t.customer?.countryFlag ?? null,
  }));

  return apiSuccess(
    { transactions },
    { requestId, total, page, pageSize: limit },
  );
}
