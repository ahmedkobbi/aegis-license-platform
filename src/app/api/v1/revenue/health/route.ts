import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeHealthScores, computeChurnPredictions } from '@/lib/health-score';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/health — all customer health scores */
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  return apiSuccess({ scores: computeHealthScores() }, { requestId: generateRequestId() });
}
