import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

const Schema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  tier: z.enum(['bronze', 'silver', 'gold', 'platinum']).default('silver'),
  commissionRate: z.number().min(0).max(0.5).default(0.15),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN', 'BILLING'] });
  if (!auth.ok) return auth.response!;

  const partners = await db.partner.findMany({
    where: { organizationId: auth.user!.organizationId },
    include: { sales: { orderBy: { createdAt: 'desc' }, take: 5 } },
    orderBy: { totalSalesCents: 'desc' },
  });

  const summary = {
    total: partners.length,
    totalSalesCents: partners.reduce((s, p) => s + p.totalSalesCents, 0),
    totalCommissionCents: partners.reduce((s, p) => s + p.totalCommissionCents, 0),
    byTier: {
      bronze: partners.filter((p) => p.tier === 'bronze').length,
      silver: partners.filter((p) => p.tier === 'silver').length,
      gold: partners.filter((p) => p.tier === 'gold').length,
      platinum: partners.filter((p) => p.tier === 'platinum').length,
    },
  };

  return apiSuccess({ partners, summary }, { requestId, total: partners.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN', 'BILLING'] });
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const referralCode = `AEGIS-${parsed.data.name.slice(0, 3).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  const partner = await db.partner.create({
    data: {
      organizationId: auth.user!.organizationId,
      name: parsed.data.name,
      email: parsed.data.email,
      tier: parsed.data.tier,
      commissionRate: parsed.data.commissionRate,
      referralCode,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: auth.user!.organizationId,
      actorId: auth.user!.id,
      actorName: auth.user!.email,
      action: 'partner.create',
      targetType: 'Partner',
      targetId: partner.id,
      targetLabel: partner.name,
      ip: null,
      metadata: JSON.stringify({ tier: partner.tier, referralCode }),
    },
  }).catch(() => {});

  return apiSuccess(partner, { requestId }, 201);
}
