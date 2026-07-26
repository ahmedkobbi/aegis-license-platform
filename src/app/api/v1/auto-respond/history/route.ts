import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/auto-respond/history
 * Returns the AI auto-responder log — each ticket it analyzed, with category,
 * sentiment, confidence, and whether it was auto-responded or escalated.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'support:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const logs = await db.autoResponderLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const summary = {
    totalAnalyzed: logs.length,
    autoResponded: logs.filter((l) => l.autoResponded).length,
    escalated: logs.filter((l) => l.escalatedToHuman).length,
    avgConfidence: logs.length ? logs.reduce((s, l) => s + l.confidence, 0) / logs.length : 0,
    avgResponseMs: logs.filter((l) => l.responseTimeMs).reduce((s, l) => s + (l.responseTimeMs ?? 0), 0) / Math.max(1, logs.filter((l) => l.responseTimeMs).length),
    byCategory: logs.reduce((acc, l) => { acc[l.category] = (acc[l.category] ?? 0) + 1; return acc; }, {} as Record<string, number>),
    bySentiment: logs.reduce((acc, l) => { acc[l.sentiment] = (acc[l.sentiment] ?? 0) + 1; return acc; }, {} as Record<string, number>),
  };
  return apiSuccess({ logs, summary }, { requestId, total: logs.length });
}
