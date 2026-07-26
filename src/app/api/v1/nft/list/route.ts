import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'licenses:read' });
  if (!auth.ok) return auth.response!;

  const mints = await db.nftMint.findMany({
    where: { organizationId: auth.user!.organizationId },
    include: {
      license: { include: { customer: { select: { name: true, email: true } }, product: { select: { name: true } } } },
      transfers: { orderBy: { createdAt: 'desc' }, take: 5 },
    },
    orderBy: { createdAt: 'desc' },
  });

  const enriched = mints.map((m) => ({
    ...m,
    metadata: m.metadata ? JSON.parse(m.metadata) : {},
  }));

  return apiSuccess({ mints: enriched }, { requestId, total: enriched.length });
}
