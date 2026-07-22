import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeRevenueSummary } from '@/lib/revenue-intelligence';

/** GET /api/v1/revenue/summary — KPI cards data */
export async function GET() {
  const requestId = generateRequestId();
  return apiSuccess(computeRevenueSummary(), { requestId });
}
