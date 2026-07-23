import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeRevenueBySegment } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/segments?dimension=plan|product|geography */
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const dimension = (url.searchParams.get('dimension') ?? 'plan') as 'plan' | 'product' | 'geography';
  return apiSuccess({ segments: computeRevenueBySegment(dimension) }, { requestId });
}
