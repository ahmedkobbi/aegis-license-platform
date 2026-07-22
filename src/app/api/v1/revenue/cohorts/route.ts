import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeCohorts } from '@/lib/revenue-intelligence';

/** GET /api/v1/revenue/cohorts — customer cohort retention table */
export async function GET() {
  const requestId = generateRequestId();
  return apiSuccess({ cohorts: computeCohorts() }, { requestId });
}
