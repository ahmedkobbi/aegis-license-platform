import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { evaluateAllEntitlements, evaluateEntitlement } from '@/lib/entitlements';
import { customers, licenses } from '@/lib/mock-data';

/**
 * GET /api/v1/entitlements/evaluate?licenseId=X&customerId=Y
 *
 * Evaluates ALL feature flags for the given context. The SDK calls this
 * on activation + heartbeat to get the full entitlement picture.
 *
 * Resolution hierarchy: LICENSE → CUSTOMER → PLAN → ORG(default)
 * First match wins; the source + reason are recorded in every result.
 *
 * For metered flags, the response includes current usage + limit + state.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const licenseId = url.searchParams.get('licenseId');
  const customerId = url.searchParams.get('customerId');
  const flagKey = url.searchParams.get('flag'); // optional — if provided, evaluate only this flag

  if (!customerId && !licenseId) {
    return apiError('VALIDATION_ERROR', 'Either licenseId or customerId is required', { requestId });
  }

  // Resolve customer + plan from licenseId or customerId.
  let customer = customerId ? customers.find((c) => c.id === customerId) : null;
  let license = licenseId ? licenses.find((l) => l.id === licenseId) : null;

  if (!customer && license) {
    customer = customers.find((c) => c.id === license!.customerId) ?? null;
  }
  if (!license && customer) {
    license = licenses.find((l) => l.customerId === customer!.id) ?? null;
  }

  if (!customer) {
    return apiError('NOT_FOUND', 'Customer not found', { requestId });
  }

  const context = {
    orgId: 'org_aegis_demo',
    planId: `plan_${customer.plan}`,
    customerId: customer.id,
    licenseId: license?.id,
  };

  if (flagKey) {
    try {
      const evaluation = evaluateEntitlement(flagKey, context);
      return apiSuccess({ evaluation }, { requestId });
    } catch (e) {
      return apiError('NOT_FOUND', (e as Error).message, { requestId });
    }
  }

  const evaluations = evaluateAllEntitlements(context);
  return apiSuccess({ evaluations, context: { customerId: customer.id, plan: customer.plan, licenseId: license?.id ?? null } }, { requestId });
}
