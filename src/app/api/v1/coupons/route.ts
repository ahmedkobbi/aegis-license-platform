import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';
import { coupons } from '@/lib/enterprise-features';

/** GET /api/v1/coupons — list coupons. POST — create coupon. */
const CreateSchema = z.object({
  code: z.string().min(3).max(50).toUpperCase(),
  type: z.enum(['percentage', 'fixed', 'free_months']),
  value: z.number().positive(),
  duration: z.enum(['once', 'repeating', 'forever']),
  durationMonths: z.number().int().positive().nullable().optional(),
  maxRedemptions: z.number().int().positive().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  validPlans: z.array(z.string()).default([]),
  newCustomersOnly: z.boolean().default(true),
});

export async function GET() {
  return apiSuccess({ coupons }, { requestId: generateRequestId(), meta: { total: coupons.length } });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const coupon = {
    id: `cpn_${crypto.randomUUID().slice(0, 8)}`,
    ...parsed.data,
    redemptionsCount: 0,
    affiliate: null,
    commissionPct: null,
    createdAt: new Date().toISOString(),
    active: true,
  };
  coupons.push(coupon as never);
  return apiSuccess(coupon, { requestId }, 201);
}
