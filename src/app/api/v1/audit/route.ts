import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { auditLogs } from '@/lib/mock-data';

/**
 * GET /api/v1/audit
 * Per §8.5: "Audit log viewer with filtering by actor/action/date."
 * Returns audit log entries, paginated + filtered.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;
  const actor = url.searchParams.get('actor');
  const action = url.searchParams.get('action');
  const q = url.searchParams.get('q');
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  let filtered = auditLogs;
  if (actor && actor !== 'ALL') filtered = filtered.filter((l) => l.actor === actor);
  if (action && action !== 'ALL') filtered = filtered.filter((l) => l.action === action);
  if (q) {
    const lower = q.toLowerCase();
    filtered = filtered.filter((l) => `${l.actor} ${l.action} ${l.targetType} ${l.targetLabel} ${l.ip ?? ''}`.toLowerCase().includes(lower));
  }
  if (from) {
    const fromTime = new Date(from).getTime();
    filtered = filtered.filter((l) => new Date(l.createdAt).getTime() >= fromTime);
  }
  if (to) {
    const toTime = new Date(to).getTime() + 86_400_000; // inclusive end of day
    filtered = filtered.filter((l) => new Date(l.createdAt).getTime() <= toTime);
  }

  const paginated = filtered.slice(offset, offset + limit);
  return apiSuccess({ logs: paginated }, { requestId, meta: { total: filtered.length, page, pageSize: limit } });
}
