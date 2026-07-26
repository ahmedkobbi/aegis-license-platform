import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeRevenueSummary } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/summary — KPI cards data */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  return apiSuccess(computeRevenueSummary(), { requestId });
}
