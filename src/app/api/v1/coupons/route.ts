import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET/POST /api/v1/coupons — list + create coupons
 * Per §8.4: Coupon + Promo Code System with stacking, redemption limits,
 * time windows, and policy scoping.
 */


const CreateSchema = z.object({
  code: z.string().min(3).max(50).regex(/^[A-Z0-9_-]+$/, 'Code must be uppercase alphanumeric/dash/underscore'),
  description: z.string().max(500).optional(),
  discountType: z.enum(['percent', 'fixed', 'trial_extension', 'feature_unlock']),
  discountValue: z.number().int().positive(),
  currency: z.string().default('USD'),
  applicablePolicyIds: z.array(z.string()).default([]),
  maxRedemptions: z.number().int().positive().nullable().optional(),
  maxRedemptionsPerCustomer: z.number().int().positive().default(1),
  stackedWith: z.array(z.string()).default([]),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  newCustomersOnly: z.boolean().default(false),
  active: z.boolean().default(true),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'coupons:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const active = url.searchParams.get('active');
  const q = url.searchParams.get('q');

  const where = {
    organizationId: getOrgIdFromAuth(auth),
    ...(active === 'true' ? { active: true } : active === 'false' ? { active: false } : {}),
    ...(q ? { OR: [{ code: { contains: q } }, { description: { contains: q } }] } : {}),
  };

  const [total, coupons] = await Promise.all([
    db.coupon.count({ where }),
    db.coupon.findMany({ where, orderBy: { createdAt: 'desc' } }),
  ]);

  const enriched = coupons.map((c) => ({
    ...c,
    applicablePolicyIds: c.applicablePolicyIds ? JSON.parse(c.applicablePolicyIds) : [],
    stackedWith: c.stackedWith ? JSON.parse(c.stackedWith) : [],
    startsAt: c.startsAt?.toISOString() ?? null,
    endsAt: c.endsAt?.toISOString() ?? null,
  }));

  return apiSuccess({ coupons: enriched }, { requestId, total });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'coupons:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Validate discountValue bounds
  if (parsed.data.discountType === 'percent' && parsed.data.discountValue > 100) {
    return apiError('VALIDATION_ERROR', 'Percent discount cannot exceed 100', { requestId });
  }

  const existing = await db.coupon.findUnique({ where: { code: parsed.data.code } });
  if (existing) return apiError('CONFLICT', 'Coupon code already exists', { requestId });

  const coupon = await db.coupon.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      code: parsed.data.code,
      description: parsed.data.description,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      currency: parsed.data.currency,
      applicablePolicyIds: JSON.stringify(parsed.data.applicablePolicyIds),
      maxRedemptions: parsed.data.maxRedemptions ?? null,
      maxRedemptionsPerCustomer: parsed.data.maxRedemptionsPerCustomer,
      stackedWith: JSON.stringify(parsed.data.stackedWith),
      startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
      endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
      newCustomersOnly: parsed.data.newCustomersOnly,
      active: parsed.data.active,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'coupon.create',
      targetType: 'Coupon',
      targetId: coupon.id,
      targetLabel: coupon.code,
      ip: null,
      metadata: JSON.stringify({ discountType: coupon.discountType, discountValue: coupon.discountValue }),
    },
  });

  return apiSuccess({
    ...coupon,
    applicablePolicyIds: parsed.data.applicablePolicyIds,
    stackedWith: parsed.data.stackedWith,
  }, { requestId }, 201);
}
