import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/pricing/models
 * List all pricing models (joined with policy).
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'pricing:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const models = await db.pricingModel.findMany({
    include: { policy: { select: { id: true, name: true, type: true, productId: true, product: { select: { name: true } } } } },
    orderBy: { createdAt: 'desc' },
  });

  const enriched = models.map((m) => ({
    ...m,
    tiers: m.tiers ? JSON.parse(m.tiers) : [],
    policyName: m.policy?.name,
    productName: m.policy?.product?.name,
  }));

  return apiSuccess({ models: enriched }, { requestId, total: enriched.length });
}
