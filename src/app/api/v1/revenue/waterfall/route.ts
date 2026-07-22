import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeMonthlyMrrBreakdown } from '@/lib/revenue-intelligence';

/** GET /api/v1/revenue/waterfall — monthly MRR movements (new/expansion/contraction/churn) */
export async function GET() {
  const requestId = generateRequestId();
  return apiSuccess({ breakdown: computeMonthlyMrrBreakdown() }, { requestId });
}
