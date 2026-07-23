import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/** GET/POST /api/v1/policies — list + create policies */
const CreateSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['PERPETUAL', 'SUBSCRIPTION', 'TRIAL', 'FLOATING']),
  durationDays: z.number().int().positive().nullable().optional(),
  maxActivations: z.number().int().positive().default(1),
  gracePeriodDays: z.number().int().positive().default(7),
  heartbeatHours: z.number().int().positive().default(24),
  entitlements: z.record(z.string(), z.unknown()).default({}),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const productId = url.searchParams.get('productId');

  const where = productId ? { productId } : {};
  const [total, rows] = await Promise.all([
    db.policy.count({ where }),
    db.policy.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  // Deserialize JSON fields for the client.
  const policies = rows.map((p) => ({
    ...p,
    entitlements: p.entitlements ? JSON.parse(p.entitlements) : {},
  }));

  return apiSuccess(
    { policies },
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

  const product = await db.product.findUnique({ where: { id: parsed.data.productId } });
  if (!product) return apiError('NOT_FOUND', 'Product not found', { requestId });

  const policy = await db.policy.create({
    data: {
      productId: parsed.data.productId,
      name: parsed.data.name,
      type: parsed.data.type,
      durationDays: parsed.data.durationDays ?? null,
      maxActivations: parsed.data.maxActivations,
      gracePeriodDays: parsed.data.gracePeriodDays,
      heartbeatHours: parsed.data.heartbeatHours,
      entitlements: JSON.stringify(parsed.data.entitlements),
    },
  });

  return apiSuccess(
    { ...policy, entitlements: parsed.data.entitlements },
    { requestId },
    201,
  );
}
