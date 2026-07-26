import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/portal/wallet/transactions
 *
 * Customer-scoped wallet transactions. Supports pagination + type filter.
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
  const type = url.searchParams.get('type');
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;

  const where = {
    customerId,
    ...(type && type !== 'ALL' ? { type } : {}),
  };

  const [total, rows, wallet] = await Promise.all([
    db.walletTransaction.count({ where }),
    db.walletTransaction.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        amountCents: true,
        currency: true,
        provider: true,
        providerRef: true,
        status: true,
        metadata: true,
        createdAt: true,
      },
    }),
    db.wallet.findUnique({
      where: { customerId },
      select: { id: true, balanceCents: true, currency: true },
    }),
  ]);

  return apiSuccess(
    {
      wallet: wallet ?? { id: null, balanceCents: 0, currency: 'USD' },
      transactions: rows.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        metadata: t.metadata ? JSON.parse(t.metadata) : null,
      })),
    },
    { requestId, total, page, pageSize: limit },
  );
}
