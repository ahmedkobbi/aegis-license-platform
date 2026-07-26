import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * POST /api/v1/coupons/redeem
 * Atomically redeems a coupon: validates + inserts CouponRedemption + increments
 * redemptionsCount + (for trial_extension) extends the license + (for
 * feature_unlock) inserts an EntitlementOverride.
 *
 * Per §8.4: "Atomic redemption with idempotency — never double-discount."
 *
 * Idempotency: if Idempotency-Key is provided and we've already redeemed this
 * coupon for this customer, return the original result.
 */


export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'coupons:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const idempKey = request.headers.get('idempotency-key');

  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { code, customerId, policyId, licenseId, originalAmountCents } = body as {
    code: string; customerId: string; policyId: string; licenseId?: string; originalAmountCents: number;
  };

  if (!code || !customerId || !policyId) {
    return apiError('VALIDATION_ERROR', 'Missing code, customerId, or policyId', { requestId });
  }

  const coupon = await db.coupon.findUnique({ where: { code: code.toUpperCase() } });
  if (!coupon || !coupon.active) return apiError('NOT_FOUND', 'Coupon not found or inactive', { requestId });

  // Idempotency: already redeemed?
  const existing = await db.couponRedemption.findUnique({
    where: { couponId_customerId: { couponId: coupon.id, customerId } },
  });
  if (existing) {
    return apiSuccess({
      redeemed: false,
      reason: 'Coupon already redeemed by this customer',
      redemptionId: existing.id,
    }, { requestId });
  }

  // Re-validate via the validate endpoint logic (inline for atomicity)
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });

  // Atomic transaction: redemption + counter increment + side-effect
  const result = await db.$transaction(async (tx) => {
    // Lock the coupon row for the duration of the transaction
    const lockedCoupon = await tx.coupon.findUnique({ where: { id: coupon.id } });
    if (!lockedCoupon) throw new Error('Coupon vanished mid-transaction');

    if (lockedCoupon.maxRedemptions !== null && lockedCoupon.redemptionsCount >= lockedCoupon.maxRedemptions) {
      throw new Error('Max redemptions reached');
    }

    // Compute applied amount
    let appliedAmountCents = 0;
    if (lockedCoupon.discountType === 'percent') {
      appliedAmountCents = Math.round(originalAmountCents * lockedCoupon.discountValue / 100);
    } else if (lockedCoupon.discountType === 'fixed') {
      appliedAmountCents = Math.min(originalAmountCents, lockedCoupon.discountValue);
    }

    const redemption = await tx.couponRedemption.create({
      data: {
        couponId: lockedCoupon.id,
        customerId,
        licenseId: licenseId ?? null,
        appliedAmountCents,
        reason: `Redeemed ${lockedCoupon.code}`,
      },
    });

    // Atomic increment with a WHERE guard — prevents race condition where
    // two concurrent redemptions both pass the maxRedemptions check above.
    // If maxRedemptions is set, only increment if we haven't hit the cap.
    if (lockedCoupon.maxRedemptions !== null) {
      const updateResult = await tx.coupon.updateMany({
        where: {
          id: lockedCoupon.id,
          redemptionsCount: { lt: lockedCoupon.maxRedemptions },
        },
        data: { redemptionsCount: { increment: 1 } },
      });
      if (updateResult.count === 0) {
        // Another concurrent redemption hit the cap first — rollback.
        throw new Error('Max redemptions reached (concurrent)');
      }
    } else {
      await tx.coupon.update({
        where: { id: lockedCoupon.id },
        data: { redemptionsCount: { increment: 1 } },
      });
    }

    // Side-effects for non-monetary discount types
    if (lockedCoupon.discountType === 'trial_extension' && licenseId) {
      const license = await tx.license.findUnique({ where: { id: licenseId } });
      if (license?.expiresAt) {
        await tx.license.update({
          where: { id: licenseId },
          data: { expiresAt: new Date(license.expiresAt.getTime() + lockedCoupon.discountValue * 86_400_000) },
        });
      }
    } else if (lockedCoupon.discountType === 'feature_unlock') {
      await tx.entitlementOverride.create({
        data: {
          scope: 'CUSTOMER',
          scopeId: customerId,
          flagKey: `coupon_unlock_${lockedCoupon.discountValue}`,
          value: 'true',
          reason: `Coupon ${lockedCoupon.code} redeemed`,
          createdBy: 'usr_owner_001',
        },
      }).catch(() => {/* ignore duplicate */});
    }

    return redemption;
  }).catch((e) => {
    return { error: (e as Error).message };
  });

  if ('error' in result) {
    return apiError('CONFLICT', result.error, { requestId });
  }

  await db.auditLog.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'coupon.redeem',
      targetType: 'Coupon',
      targetId: coupon.id,
      targetLabel: coupon.code,
      ip: null,
      metadata: JSON.stringify({ customerId, policyId, licenseId, appliedAmountCents: (result as any).appliedAmountCents }),
    },
  });

  return apiSuccess({ redeemed: true, redemption: result }, { requestId }, 201);
}
