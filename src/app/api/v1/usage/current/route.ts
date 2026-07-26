import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { computeUsage, flagByKey, computeRollups } from '@/lib/entitlements';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/usage/current?customerId=X&feature=Y
 * GET /api/v1/usage/current?customerId=X  (returns all features for the customer)
 * GET /api/v1/usage/current  (returns all rollups — admin dashboard)
 *
 * Returns current-period usage for metered features.
 * The SDK calls this to check "how close am I to my limit?" before
 * performing a metered action.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'entitlements:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const customerId = url.searchParams.get('customerId');
  const feature = url.searchParams.get('feature');

  // Admin mode — return all rollups for the dashboard.
  if (!customerId) {
    const rollups = computeRollups();
    return apiSuccess({ rollups }, { requestId, total: rollups.length });
  }

  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true },
  });
  if (!customer) {
    return apiError('NOT_FOUND', `Customer ${customerId} not found`, { requestId });
  }

  if (feature) {
    const flag = flagByKey(feature);
    if (!flag) return apiError('NOT_FOUND', `Feature ${feature} not found`, { requestId });
    if (!flag.metered) return apiError('VALIDATION_ERROR', `Feature ${feature} is not metered`, { requestId });
    const usage = computeUsage(customerId, feature);
    return apiSuccess({ customerId, feature, ...usage }, { requestId });
  }

  // Return all metered features for this customer.
  const rollups = computeRollups().filter((r) => r.customerId === customerId);
  return apiSuccess({ customerId, rollups }, { requestId, total: rollups.length });
}
