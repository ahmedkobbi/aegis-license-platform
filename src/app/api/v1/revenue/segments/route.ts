import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { computeRevenueSegments } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/segments?dimension=plan|product|geography */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const url = new URL(request.url);
  const dimension = url.searchParams.get('dimension') as 'plan' | 'product' | 'geography';
  if (!dimension || !['plan', 'product', 'geography'].includes(dimension)) {
    return apiError('VALIDATION_ERROR', 'dimension must be plan, product, or geography', { requestId });
  }

  const segments = await computeRevenueSegments(dimension);
  return apiSuccess(segments, { requestId });
}
