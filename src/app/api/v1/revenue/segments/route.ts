import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeRevenueBySegment } from '@/lib/revenue-intelligence';

/** GET /api/v1/revenue/segments?dimension=plan|product|geography */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const dimension = (url.searchParams.get('dimension') ?? 'plan') as 'plan' | 'product' | 'geography';
  return apiSuccess({ segments: computeRevenueBySegment(dimension) }, { requestId });
}
