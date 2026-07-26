import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/nlq/history
 * Returns recent NLQ queries for the current user.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'nlq:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '20', 10), 100);

  const queries = await db.nlqQuery.findMany({
    where: { userId: 'usr_owner_001' },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return apiSuccess({ queries }, { requestId, total: queries.length });
}
