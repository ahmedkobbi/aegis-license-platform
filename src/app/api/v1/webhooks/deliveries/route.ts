import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const url = new URL(request.url);
  const endpointId = url.searchParams.get('endpointId');
  const status = url.searchParams.get('status');
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 200);

  const deliveries = await db.webhookDelivery.findMany({
    where: {
      endpoint: { organizationId: auth.user!.organizationId },
      ...(endpointId ? { endpointId } : {}),
      ...(status ? { status } : {}),
    },
    include: {
      endpoint: { select: { url: true, events: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  const summary = {
    total: deliveries.length,
    delivered: deliveries.filter((d) => d.status === 'delivered').length,
    failed: deliveries.filter((d) => d.status === 'failed').length,
    retrying: deliveries.filter((d) => d.status === 'retrying').length,
    deadLetter: deliveries.filter((d) => d.status === 'dead_letter').length,
    avgResponseMs: deliveries.filter((d) => d.responseTimeMs).reduce((s, d) => s + (d.responseTimeMs ?? 0), 0) / Math.max(1, deliveries.filter((d) => d.responseTimeMs).length),
  };

  return apiSuccess({ deliveries, summary }, { requestId, total: deliveries.length });
}
