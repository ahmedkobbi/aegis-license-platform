import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeHealthScores, computeChurnPredictions } from '@/lib/health-score';

/** GET /api/v1/revenue/health — all customer health scores */
export async function GET() {
  return apiSuccess({ scores: computeHealthScores() }, { requestId: generateRequestId() });
}
