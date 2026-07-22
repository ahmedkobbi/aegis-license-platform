import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { products } from '@/lib/mock-data';
import { z } from 'zod';

/**
 * GET /api/v1/products — list all products
 * POST /api/v1/products — create a product
 * Per §8.5: "Manage products, policies, licenses, customers, machines,
 * API keys, webhook endpoints."
 */
const CreateSchema = z.object({ name: z.string().min(1), slug: z.string().min(1) });

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const paginated = products.slice(offset, offset + limit);
  return apiSuccess({ products: paginated }, { requestId, meta: { total: products.length, page, pageSize: limit } });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  const product = { id: `prd_${crypto.randomUUID().slice(0, 8)}`, name: parsed.data.name, slug: parsed.data.slug, organizationId: 'org_aegis_demo' };
  products.push(product);
  return apiSuccess(product, { requestId }, 201);
}
