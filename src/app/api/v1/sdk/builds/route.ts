import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';

/**
 * GET /api/v1/sdk/builds
 * List all SDK builds for the organization.
 */
export async function GET() {
  const requestId = generateRequestId();
  const builds = await db.sdkBuild.findMany({
    where: { organizationId: 'org_aegis_demo' },
    orderBy: { createdAt: 'desc' },
  });
  return apiSuccess({ builds }, { requestId, total: builds.length });
}
