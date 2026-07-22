import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeNrr, computeGrr } from '@/lib/revenue-intelligence';

/** GET /api/v1/revenue/nrr — Net Revenue Retention + Gross Revenue Retention */
export async function GET() {
  const requestId = generateRequestId();
  return apiSuccess({ nrr: computeNrr(), grr: computeGrr() }, { requestId });
}
