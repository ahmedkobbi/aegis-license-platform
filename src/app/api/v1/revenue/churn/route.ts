import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeChurn } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/churn — churn data per month */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const churn = await computeChurn();
  return apiSuccess({ churn }, { requestId });
}
