import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeChurnPredictions } from '@/lib/health-score';

/** GET /api/v1/revenue/churn — churn predictions for all customers */
export async function GET() {
  return apiSuccess({ predictions: computeChurnPredictions() }, { requestId: generateRequestId() });
}
