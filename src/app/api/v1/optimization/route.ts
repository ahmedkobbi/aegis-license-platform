import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { computeUsage, flagByKey } from '@/lib/entitlements';
import { computeHealthScore } from '@/lib/health-score';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/optimization
 * Per §8.5: AI License Optimization Recommendations.
 *
 * Analyzes each customer and generates actionable recommendations:
 *   - Upsell: "Customer Y is at 95% of API limit — suggest Enterprise"
 *   - Downsell: "Customer X has 10 seats but uses 3 — suggest 5-seat plan"
 *   - Training: "Customer Z pays for Pro but never uses 'priority-sync'"
 *   - At-risk: "Customer W declining usage — schedule retention call"
 */

const PLAN_PRICES: Record<string, number> = {
  starter: 1900,
  pro: 4900,
  enterprise: 49900,
};

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: '*:read' });
  if (!auth.ok) return auth.response!;

  const customers = await db.customer.findMany({
    include: {
      licenses: {
        include: {
          policy: { select: { name: true, type: true } },
          _count: { select: { machines: true } },
        },
      },
    },
  });

  // computeHealthScore is now async — use Promise.all
  const recommendations = await Promise.all(
    customers.map(async (c) => {
      const custLicenses = c.licenses;
      const activeLicenses = custLicenses.filter((l) => l.status === 'ACTIVE' || l.status === 'TRIAL');
      const health = await computeHealthScore(c.id);
      const recs: Array<{
        type: 'upsell' | 'downsell' | 'training' | 'retention';
        title: string;
        description: string;
        impact: string;
        priority: 'high' | 'medium' | 'low';
      }> = [];

      // Check API usage for upsell
      const apiUsage = computeUsage(c.id, 'api-calls');
      if (apiUsage.percentage !== null && apiUsage.percentage > 80) {
        const nextPlan = c.plan === 'starter' ? 'pro' : 'enterprise';
        const priceDiff = PLAN_PRICES[nextPlan] - PLAN_PRICES[c.plan];
        recs.push({
          type: 'upsell',
          title: `Upgrade to ${nextPlan}`,
          description: `Customer is using ${apiUsage.percentage.toFixed(0)}% of API limit. Suggest upgrading from ${c.plan} to ${nextPlan}.`,
          impact: `+${formatPrice(priceDiff)}/mo MRR`,
          priority: 'high',
        });
      }

      // Check seat utilization for downsell
      let totalSeats = 0;
      let usedSeats = 0;
      for (const l of activeLicenses) {
        const ent = l.entitlements ? (JSON.parse(l.entitlements) as { seats?: number; features?: string[] }) : {};
        totalSeats += ent.seats ?? 1;
        usedSeats += l._count?.machines ?? 0;
      }
      if (totalSeats > 5 && usedSeats < totalSeats * 0.3) {
        recs.push({
          type: 'downsell',
          title: 'Reduce seat count',
          description: `Customer has ${totalSeats} seats but only uses ${usedSeats}. Consider reducing to ${Math.max(1, Math.ceil(totalSeats * 0.5))} seats.`,
          impact: `Prevents churn — saves ${formatPrice(PLAN_PRICES[c.plan])}/mo vs. cancellation`,
          priority: 'medium',
        });
      }

      // Check feature adoption for training
      const allFeatures = activeLicenses.flatMap((l) => {
        const ent = l.entitlements ? (JSON.parse(l.entitlements) as { features?: string[] }) : {};
        return ent.features ?? [];
      });
      const uniqueFeatures = Array.from(new Set(allFeatures));
      if (uniqueFeatures.length > 3 && health.score < 60) {
        recs.push({
          type: 'training',
          title: 'Feature adoption session',
          description: `Customer has access to ${uniqueFeatures.length} features but health score is low. Schedule a training session.`,
          impact: 'Improves retention by ~15%',
          priority: 'low',
        });
      }

      // Check health for retention
      if (health.state === 'critical') {
        recs.push({
          type: 'retention',
          title: 'Schedule retention call',
          description: `Health score is ${health.score}/100 (critical). ${health.recommendation}`,
          impact: `Saves ${formatPrice(PLAN_PRICES[c.plan])}/mo MRR`,
          priority: 'high',
        });
      }

      return {
        customerId: c.id,
        customerName: c.name ?? c.email,
        flag: c.countryFlag,
        plan: c.plan,
        healthScore: health.score,
        recommendations: recs,
      };
    }),
  );

  const filtered = recommendations.filter((r) => r.recommendations.length > 0);

  const summary = {
    totalRecommendations: filtered.reduce((s, r) => s + r.recommendations.length, 0),
    upsellOpportunities: filtered.filter((r) => r.recommendations.some((rec) => rec.type === 'upsell')).length,
    downsellOpportunities: filtered.filter((r) => r.recommendations.some((rec) => rec.type === 'downsell')).length,
    atRiskCustomers: filtered.filter((r) => r.recommendations.some((rec) => rec.type === 'retention')).length,
    estimatedUpsellMrr: filtered.reduce((s, r) => {
      const upsell = r.recommendations.find((rec) => rec.type === 'upsell');
      if (!upsell) return s;
      const match = upsell.impact.match(/\+(\d+)\/mo/);
      return s + (match ? parseInt(match[1], 10) : 0);
    }, 0),
  };

  return apiSuccess({ recommendations: filtered, summary }, { requestId });
}

function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(0)}`;
}
