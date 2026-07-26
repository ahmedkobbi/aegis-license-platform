import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeCohorts } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/cohorts — customer cohort retention table */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  return apiSuccess({ cohorts: computeCohorts() }, { requestId });
}
