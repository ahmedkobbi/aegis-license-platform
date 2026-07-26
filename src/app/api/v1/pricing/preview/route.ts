import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/pricing/preview
 * Computes the cost for a given policy + usage quantity, applying the
 * pricing model's tiered/overage/stair-step rules.
 *
 * Per §8.4: "Cost preview before checkout — never surprise the customer."
 */
export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'pricing:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { policyId, quantity = 1, customerId } = body as { policyId: string; quantity?: number; customerId?: string };

  const model = await db.pricingModel.findUnique({ where: { policyId } });
  if (!model) return apiError('NOT_FOUND', 'No pricing model for this policy', { requestId });

  let baseCostCents = model.basePriceCents;
  let overageCostCents = 0;
  let tierApplied: { upTo: number | null; priceCents: number; label?: string } | null = null;
  const breakdown: { label: string; amountCents: number }[] = [];

  if (model.modelType === 'flat') {
    breakdown.push({ label: 'Base price', amountCents: baseCostCents });
  } else if (model.modelType === 'tiered') {
    const tiers: { upTo: number | null; priceCents: number; label?: string }[] = JSON.parse(model.tiers || '[]');
    // Find the tier matching this quantity
    for (const t of tiers) {
      if (t.upTo === null || quantity <= t.upTo) {
        tierApplied = t;
        baseCostCents = t.priceCents;
        breakdown.push({ label: t.label || `Tier (up to ${t.upTo ?? '∞'})`, amountCents: t.priceCents });
        break;
      }
    }
  } else if (model.modelType === 'overage') {
    breakdown.push({ label: 'Base (includes ' + (model.includedQuantity ?? 0) + ')', amountCents: baseCostCents });
    if (model.includedQuantity !== null && quantity > model.includedQuantity) {
      const overageUnits = quantity - model.includedQuantity;
      overageCostCents = overageUnits * (model.overagePriceCents ?? 0);
      breakdown.push({ label: `Overage (${overageUnits} × ${model.overagePriceCents}¢)`, amountCents: overageCostCents });
    }
  } else if (model.modelType === 'stair_step') {
    // Package pricing — quantity rounded up to the next package size
    const tiers: { upTo: number | null; priceCents: number; label?: string }[] = JSON.parse(model.tiers || '[]');
    for (const t of tiers) {
      if (t.upTo === null || quantity <= t.upTo) {
        tierApplied = t;
        baseCostCents = t.priceCents;
        breakdown.push({ label: t.label || 'Package', amountCents: t.priceCents });
        break;
      }
    }
  }

  const totalCents = baseCostCents + overageCostCents;

  return apiSuccess({
    policyId,
    modelType: model.modelType,
    quantity,
    breakdown,
    baseCostCents,
    overageCostCents,
    totalCents,
    currency: model.currency,
    tierApplied,
  }, { requestId });
}
