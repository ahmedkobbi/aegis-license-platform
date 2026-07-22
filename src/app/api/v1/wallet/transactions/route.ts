import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { walletTransactions, customers } from '@/lib/mock-data';

/**
 * GET /api/v1/wallet/transactions
 * Returns all wallet transactions, paginated + enriched with customer info.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const customerId = url.searchParams.get('customerId');

  let filtered = walletTransactions;
  if (customerId) filtered = filtered.filter((w) => w.customerId === customerId);

  const paginated = filtered.slice(offset, offset + limit);
  const enriched = paginated.map((w) => {
    const customer = customers.find((c) => c.id === w.customerId);
    return {
      ...w,
      customerName: customer?.name ?? null,
      customerFlag: customer?.countryFlag ?? null,
    };
  });

  return apiSuccess({ transactions: enriched }, { requestId, meta: { total: filtered.length, page, pageSize: limit } });
}
