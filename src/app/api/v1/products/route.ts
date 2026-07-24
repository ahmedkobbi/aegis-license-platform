import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/** GET/POST /api/v1/products — list + create products */
const CreateSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
});


export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    db.product.count({ where: { organizationId: getOrgIdFromAuth(auth) } }),
    db.product.findMany({
      where: { organizationId: getOrgIdFromAuth(auth) },
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return apiSuccess(
    { products: rows },
    { requestId, total, page, pageSize: limit },
  );
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success)
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );

  const existing = await db.product.findFirst({
    where: { organizationId: getOrgIdFromAuth(auth), slug: parsed.data.slug },
  });
  if (existing) return apiError('CONFLICT', 'Product slug already exists', { requestId });

  const product = await db.product.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      name: parsed.data.name,
      slug: parsed.data.slug,
    },
  });

  return apiSuccess(product, { requestId }, 201);
}
