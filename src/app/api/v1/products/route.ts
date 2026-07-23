import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/** GET/POST /api/v1/products — list + create products */
const CreateSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
});

const ORG_ID = 'org_aegis_demo';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    db.product.count({ where: { organizationId: ORG_ID } }),
    db.product.findMany({
      where: { organizationId: ORG_ID },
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
    where: { organizationId: ORG_ID, slug: parsed.data.slug },
  });
  if (existing) return apiError('CONFLICT', 'Product slug already exists', { requestId });

  const product = await db.product.create({
    data: {
      organizationId: ORG_ID,
      name: parsed.data.name,
      slug: parsed.data.slug,
    },
  });

  return apiSuccess(product, { requestId }, 201);
}
