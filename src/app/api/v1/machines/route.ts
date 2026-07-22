import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { machines, licenses, customers } from '@/lib/mock-data';

/**
 * GET /api/v1/machines
 * Returns machines with license + customer info, paginated + filtered.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const lockState = url.searchParams.get('lockState');
  const q = url.searchParams.get('q');

  let filtered = machines;
  if (lockState && lockState !== 'ALL') filtered = filtered.filter((m) => m.lockState === lockState);
  if (q) {
    const lower = q.toLowerCase();
    filtered = filtered.filter((m) => {
      const license = licenses.find((l) => l.id === m.licenseId);
      const customer = license ? customers.find((c) => c.id === license.customerId) : null;
      const haystack = `${m.name} ${m.os} ${m.fingerprint} ${customer?.email ?? ''} ${customer?.name ?? ''}`.toLowerCase();
      return haystack.includes(lower);
    });
  }

  const paginated = filtered.slice(offset, offset + limit);
  const enriched = paginated.map((m) => {
    const license = licenses.find((l) => l.id === m.licenseId);
    const customer = license ? customers.find((c) => c.id === license.customerId) : null;
    return {
      ...m,
      licenseKey: license?.key ?? null,
      customerName: customer?.name ?? null,
      customerEmail: customer?.email ?? null,
    };
  });

  return apiSuccess({ machines: enriched }, { requestId, meta: { total: filtered.length, page, pageSize: limit } });
}
