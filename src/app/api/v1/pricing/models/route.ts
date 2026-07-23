import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/pricing/models
 * List all pricing models (joined with policy).
 */
export async function GET() {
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
