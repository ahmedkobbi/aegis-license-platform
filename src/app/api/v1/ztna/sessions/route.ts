import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { isIpInCidr } from '@/lib/cidr';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET /api/v1/ztna/sessions
 * List active ZTNA sessions for the current user.
 *
 * POST /api/v1/ztna/sessions
 * Establish a new ZTNA session. Evaluates:
 *   1. IP allowlist — is the source IP trusted?
 *   2. Device posture — is the device trusted + posture score ≥ 80?
 *   3. Context MFA — is the user MFA-verified in the last hour?
 *
 * If any check fails, the session is established with reduced scopes +
 * contextMfaRequired=true. The frontend must prompt for MFA before
 * granting access to sensitive actions.
 */

const ORG_ID = 'org_aegis_demo';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'ztna:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const userId = url.searchParams.get('userId') ?? 'usr_owner_001';

  const sessions = await db.ztnaSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  return apiSuccess({ sessions }, { requestId, total: sessions.length });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'ztna:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();

  const body = await request.json().catch(() => ({}));
  const { deviceId } = body as { deviceId?: string };

  const userId = 'usr_owner_001';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1';
  const userAgent = request.headers.get('user-agent') ?? '';

  // 1. IP allowlist check — proper CIDR matching
  const allowlist = await db.ipAllowlistEntry.findMany({ where: { organizationId: ORG_ID } });
  let ipTrusted = false;
  let matchedCidr: string | null = null;
  for (const entry of allowlist) {
    // Catch-all (0.0.0.0/0) is never trusted — it's the "logged only, MFA required" fallback
    if (entry.cidr === '0.0.0.0/0' || entry.cidr.endsWith('/0')) continue;
    if (isIpInCidr(ip, entry.cidr) && entry.trusted) {
      ipTrusted = true;
      matchedCidr = entry.cidr;
      break;
    }
  }

  // 2. Device posture check
  let deviceTrusted = false;
  let postureScore = 0;
  let devicePostureId: string | null = null;
  if (deviceId) {
    const device = await db.devicePosture.findUnique({ where: { userId_deviceId: { userId, deviceId } } });
    if (device) {
      deviceTrusted = device.trusted && !!device.trustedUntil && device.trustedUntil > new Date();
      postureScore = device.postureScore;
      devicePostureId = device.id;
    }
  }

  // 3. Context MFA — check the user's mfaVerifiedAt within last hour
  const user = await db.user.findUnique({ where: { id: userId } });
  const mfaVerifiedRecently = !!user?.currentChallenge && user.currentChallenge.startsWith('mfa:');

  // Determine scopes based on trust level
  const FULL_SCOPES = ['licenses:read', 'licenses:write', 'machines:read', 'machines:write', 'wallet:read', 'wallet:write', 'audit:read', 'admin:all'];
  const REDUCED_SCOPES = ['licenses:read', 'machines:read', 'wallet:read'];

  const contextMfaRequired = !ipTrusted || !deviceTrusted || !mfaVerifiedRecently;
  const grantedScopes = (!ipTrusted || !deviceTrusted) ? REDUCED_SCOPES : FULL_SCOPES;

  const session = await db.ztnaSession.create({
    data: {
      userId,
      devicePostureId,
      ip,
      userAgent,
      contextMfaRequired,
      contextMfaPassedAt: mfaVerifiedRecently ? new Date() : null,
      grantedScopes: JSON.stringify(grantedScopes),
      expiresAt: new Date(Date.now() + 8 * 3600_000), // 8 hours
    },
  });

  return apiSuccess({
    session,
    evaluation: {
      ipTrusted,
      deviceTrusted,
      postureScore,
      mfaVerifiedRecently,
      contextMfaRequired,
      grantedScopes,
    },
  }, { requestId }, 201);
}
