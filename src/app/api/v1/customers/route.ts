import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { customers } from '@/lib/mock-data';
import { z } from 'zod';

/** GET/POST /api/v1/customers — list + create customers */
const CreateSchema = z.object({
  email: z.string().email(), name: z.string().optional(), plan: z.string().default('starter'),
  locale: z.string().default('en'), country: z.string().optional(),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const q = url.searchParams.get('q');
  const filtered = q ? customers.filter((c) => `${c.email} ${c.name ?? ''} ${c.country}`.toLowerCase().includes(q.toLowerCase())) : customers;
  return apiSuccess({ customers: filtered }, { requestId, meta: { total: filtered.length } });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  const customer = { id: `cus_${crypto.randomUUID().slice(0, 8)}`, ...parsed.data, stripeCustomerId: null, walletBalanceCents: 0, countryFlag: '🇸🇬', createdAt: new Date().toISOString() };
  customers.push(customer as never);
  return apiSuccess(customer, { requestId }, 201);
}
