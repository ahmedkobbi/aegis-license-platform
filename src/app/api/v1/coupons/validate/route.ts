import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * POST /api/v1/coupons/validate
 * Validates a coupon code against a customer + policy context WITHOUT redeeming it.
 *
 * Checks:
 *   - Coupon exists + is active
 *   - Time window (startsAt ≤ now ≤ endsAt)
 *   - Max redemptions not exceeded (global + per-customer)
 *   - newCustomersOnly enforced
 *   - Policy is in applicablePolicyIds (or list is empty = all)
 *   - Stacking rules respected (other coupons in cart must be in stackedWith)
 *
 * Returns the discounted amount + full validation breakdown.
 */


export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'coupons:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { code, customerId, policyId, originalAmountCents, otherCouponCodes = [] } = body as {
    code: string; customerId: string; policyId: string; originalAmountCents: number; otherCouponCodes?: string[];
  };

  if (!code || !customerId || !policyId || typeof originalAmountCents !== 'number') {
    return apiError('VALIDATION_ERROR', 'Missing required fields', { requestId });
  }

  const coupon = await db.coupon.findUnique({ where: { code: code.toUpperCase() } });
  if (!coupon || !coupon.active) {
    return apiSuccess({ valid: false, reason: 'Coupon not found or inactive' }, { requestId });
  }

  const now = new Date();
  const errors: string[] = [];

  // Time window
  if (coupon.startsAt && now < coupon.startsAt) errors.push('Coupon not yet active');
  if (coupon.endsAt && now > coupon.endsAt) errors.push('Coupon has expired');

  // Max redemptions (global)
  if (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions) {
    errors.push('Max redemptions reached');
  }

  // Per-customer limit
  const customerRedemptions = await db.couponRedemption.count({ where: { couponId: coupon.id, customerId } });
  if (customerRedemptions >= coupon.maxRedemptionsPerCustomer) {
    errors.push(`Customer already redeemed this coupon ${customerRedemptions} time(s)`);
  }

  // newCustomersOnly
  if (coupon.newCustomersOnly) {
    const customerLicenses = await db.license.count({ where: { customerId } });
    if (customerLicenses > 0) errors.push('Coupon is for new customers only');
  }

  // Policy applicability
  const applicable: string[] = JSON.parse(coupon.applicablePolicyIds || '[]');
  if (applicable.length > 0 && !applicable.includes(policyId)) {
    errors.push('Coupon not valid for this policy');
  }

  // Stacking — every other coupon in the cart must be listed in this coupon's stackedWith
  const stackedWith: string[] = JSON.parse(coupon.stackedWith || '[]');
  for (const otherCode of otherCouponCodes) {
    if (otherCode.toUpperCase() === code.toUpperCase()) continue;
    const other = await db.coupon.findUnique({ where: { code: otherCode.toUpperCase() } });
    if (other && !stackedWith.includes(other.id)) {
      errors.push(`Cannot stack with ${otherCode}`);
    }
  }

  // Compute discount
  let discountedAmountCents = originalAmountCents;
  if (errors.length === 0) {
    if (coupon.discountType === 'percent') {
      discountedAmountCents = Math.round(originalAmountCents * (1 - coupon.discountValue / 100));
    } else if (coupon.discountType === 'fixed') {
      discountedAmountCents = Math.max(0, originalAmountCents - coupon.discountValue);
    } else if (coupon.discountType === 'trial_extension') {
      // No monetary discount — adds trial days at redemption time
      discountedAmountCents = originalAmountCents;
    } else if (coupon.discountType === 'feature_unlock') {
      // No monetary discount — unlocks a feature flag at redemption time
      discountedAmountCents = originalAmountCents;
    }
  }

  return apiSuccess({
    valid: errors.length === 0,
    errors,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      description: coupon.description,
      redemptionsCount: coupon.redemptionsCount,
      maxRedemptions: coupon.maxRedemptions,
    },
    originalAmountCents,
    discountedAmountCents,
    savingsCents: originalAmountCents - discountedAmountCents,
  }, { requestId });
}
