import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeRevenueWaterfall } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/waterfall — monthly MRR movements (new/expansion/contraction/churn) */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const waterfall = await computeRevenueWaterfall();
  return apiSuccess({ waterfall }, { requestId });
}
