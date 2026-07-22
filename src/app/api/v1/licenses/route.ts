import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { licenses, customers, products, policies } from '@/lib/mock-data';

/**
 * GET /api/v1/licenses
 * Per §16: "Don't skip pagination on any list endpoint."
 * Returns licenses with customer + product info, paginated + filtered.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '20', 10), 100);
  const offset = (page - 1) * limit;
  const status = url.searchParams.get('status');
  const policyId = url.searchParams.get('policy');
  const q = url.searchParams.get('q');

  let filtered = licenses;
  if (status && status !== 'ALL') filtered = filtered.filter((l) => l.status === status);
  if (policyId && policyId !== 'ALL') filtered = filtered.filter((l) => l.policyId === policyId);
  if (q) {
    const lower = q.toLowerCase();
    filtered = filtered.filter((l) => {
      const customer = customers.find((c) => c.id === l.customerId);
      const product = products.find((p) => p.id === l.productId);
      const haystack = `${l.key} ${customer?.email ?? ''} ${customer?.name ?? ''} ${product?.name ?? ''}`.toLowerCase();
      return haystack.includes(lower);
    });
  }

  const paginated = filtered.slice(offset, offset + limit);
  const enriched = paginated.map((l) => {
    const customer = customers.find((c) => c.id === l.customerId);
    const product = products.find((p) => p.id === l.productId);
    return {
      ...l,
      customer: customer ? { name: customer.name, email: customer.email, countryFlag: customer.countryFlag } : null,
      productName: product?.name ?? null,
    };
  });

  return apiSuccess({ licenses: enriched }, { requestId, meta: { total: filtered.length, page, pageSize: limit } });
}
