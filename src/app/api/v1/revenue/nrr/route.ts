import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeNrr } from '@/lib/revenue-intelligence';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/nrr — Net Revenue Retention */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const nrr = await computeNrr();
  return apiSuccess({
    nrrPct: nrr.nrrPct,
    healthy: nrr.healthy,
    components: nrr.components,
    grrPct: Math.min(nrr.nrrPct, 100), // GRR ≤ NRR (no expansion in GRR)
  }, { requestId });
}
