import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeMonthlyMrrBreakdown } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/waterfall — monthly MRR movements (new/expansion/contraction/churn) */
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  return apiSuccess({ breakdown: computeMonthlyMrrBreakdown() }, { requestId });
}
