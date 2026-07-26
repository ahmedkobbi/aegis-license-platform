import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { evaluateAllEntitlements, evaluateEntitlement } from '@/lib/entitlements';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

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
  const auth = await requireAuth(request, { scope: 'entitlements:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const licenseId = url.searchParams.get('licenseId');
  const customerId = url.searchParams.get('customerId');
  const flagKey = url.searchParams.get('flag');

  if (!customerId && !licenseId) {
    return apiError('VALIDATION_ERROR', 'Either licenseId or customerId is required', { requestId });
  }

  // Resolve customer + license from DB.
  let customer: { id: string; plan: string } | null = null;
  let license: { id: string; customerId: string } | null = null;

  if (licenseId) {
    license = await db.license.findUnique({
      where: { id: licenseId },
      select: { id: true, customerId: true },
    });
    if (license) {
      customer = await db.customer.findUnique({
        where: { id: license.customerId },
        select: { id: true, plan: true },
      });
    }
  } else if (customerId) {
    customer = await db.customer.findUnique({
      where: { id: customerId },
      select: { id: true, plan: true },
    });
    if (customer) {
      license = await db.license.findFirst({
        where: { customerId: customer.id },
        select: { id: true, customerId: true },
      });
    }
  }

  if (!customer) {
    return apiError('NOT_FOUND', 'Customer not found', { requestId });
  }

  const context = {
    orgId: getOrgIdFromAuth(auth),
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
  return apiSuccess(
    {
      evaluations,
      context: { customerId: customer.id, plan: customer.plan, licenseId: license?.id ?? null },
    },
    { requestId },
  );
}
