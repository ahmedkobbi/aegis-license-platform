import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';

/**
 * GET /api/v1/dark-web/findings
 * List all dark web findings for the org.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  const findings = await db.darkWebFinding.findMany({
    where: { scan: { organizationId: auth.user!.organizationId } },
    include: { scan: { select: { scanType: true, createdAt: true } } },
    orderBy: { severity: 'asc' },
    take: 200,
  });

  const summary = {
    total: findings.length,
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
    open: findings.filter((f) => f.remediationStatus === 'open').length,
    resolved: findings.filter((f) => f.remediationStatus === 'resolved').length,
  };

  return apiSuccess({ findings, summary }, { requestId, total: findings.length });
}
