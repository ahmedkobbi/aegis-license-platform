import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeHealthScore, predictChurn } from '@/lib/health-score';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/** GET /api/v1/revenue/health — all customer health scores + churn predictions */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'revenue:read' });
  if (!auth.ok) return auth.response!;

  const customers = await db.customer.findMany({
    where: { organizationId: auth.user!.organizationId },
    select: { id: true, name: true, email: true, countryFlag: true, plan: true },
    take: 100,
  });

  const results = await Promise.all(
    customers.map(async (c) => {
      const [health, churn] = await Promise.all([
        computeHealthScore(c.id),
        predictChurn(c.id),
      ]);
      return {
        customerId: c.id,
        customerName: c.name ?? c.email,
        flag: c.countryFlag ?? '🏴',
        plan: c.plan,
        healthScore: health.score,
        healthState: health.state,
        churnProbability: churn.probability,
        churnRiskLevel: churn.riskLevel,
        topRiskFactors: churn.topRiskFactors,
        recommendation: health.recommendation,
      };
    }),
  );

  const summary = {
    total: results.length,
    healthy: results.filter((r) => r.healthState === 'healthy').length,
    attention: results.filter((r) => r.healthState === 'attention').length,
    critical: results.filter((r) => r.healthState === 'critical').length,
    highChurnRisk: results.filter((r) => r.churnRiskLevel === 'high').length,
  };

  return apiSuccess({ customers: results, summary }, { requestId });
}
