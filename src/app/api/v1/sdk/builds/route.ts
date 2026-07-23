import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/sdk/builds
 * List all SDK builds for the organization.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const builds = await db.sdkBuild.findMany({
    where: { organizationId: 'org_aegis_demo' },
    orderBy: { createdAt: 'desc' },
  });
  return apiSuccess({ builds }, { requestId, total: builds.length });
}
