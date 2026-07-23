import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeNrr, computeGrr } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/nrr — Net Revenue Retention + Gross Revenue Retention */
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  return apiSuccess({ nrr: computeNrr(), grr: computeGrr() }, { requestId });
}
