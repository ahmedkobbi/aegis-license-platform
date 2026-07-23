import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeChurnPredictions } from '@/lib/health-score';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/churn — churn predictions for all customers */
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  return apiSuccess({ predictions: computeChurnPredictions() }, { requestId: generateRequestId() });
}
