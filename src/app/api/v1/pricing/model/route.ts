import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { pricingModels, computeUsageCost } from '@/lib/enterprise-features';

/** GET /api/v1/pricing/model?policyId=X — get pricing model + usage cost */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const policyId = url.searchParams.get('policyId');
  const customerId = url.searchParams.get('customerId');

  if (!policyId) {
    return apiSuccess({ models: pricingModels }, { requestId });
  }

  const model = pricingModels.find((m) => m.policyId === policyId);
  if (!model) return apiError('NOT_FOUND', 'Pricing model not found', { requestId });

  const cost = customerId ? computeUsageCost(customerId, policyId) : null;

  return apiSuccess({ model, cost }, { requestId });
}
