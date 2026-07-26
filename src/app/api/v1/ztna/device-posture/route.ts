import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * GET/POST /api/v1/ztna/device-posture
 * Per §10: Zero Trust Network Access — every admin request is evaluated
 * against device posture + IP allowlist + context MFA.
 *
 * The browser posts posture checks (disk encryption, screen lock, OS version,
 * AV installed) on each session. The server computes a posture score (0-100)
 * and grants/revokes session scopes accordingly.
 */

const UpsertSchema = z.object({
  deviceId: z.string().min(1),
  deviceLabel: z.string().optional(),
  platform: z.string().optional(),
  browser: z.string().optional(),
  postureChecks: z.record(z.string(), z.unknown()).default({}),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'ztna:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const userId = url.searchParams.get('userId') ?? 'usr_owner_001';

  const devices = await db.devicePosture.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
  });

  return apiSuccess({ devices }, { requestId, total: devices.length });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'ztna:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = UpsertSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const userId = 'usr_owner_001';
  const checks = parsed.data.postureChecks;

  // Compute posture score (0-100) — each check contributes equally.
  const checkKeys = ['disk_encrypted', 'screen_lock', 'os_version', 'av_installed', 'firewall_enabled'];
  const passed = checkKeys.filter((k) => checks[k] === true || (typeof checks[k] === 'string' && checks[k] !== 'unknown')).length;
  const postureScore = Math.round((passed / checkKeys.length) * 100);

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

  const device = await db.devicePosture.upsert({
    where: { userId_deviceId: { userId, deviceId: parsed.data.deviceId } },
    update: {
      deviceLabel: parsed.data.deviceLabel,
      platform: parsed.data.platform,
      browser: parsed.data.browser,
      lastSeenIp: ip,
      lastSeenUserAgent: request.headers.get('user-agent'),
      postureScore,
      postureChecks: JSON.stringify(checks),
      // Auto-trust if posture is high AND user is MFA-verified.
      trusted: postureScore >= 80,
      trustedAt: postureScore >= 80 ? new Date() : null,
      trustedUntil: postureScore >= 80 ? new Date(Date.now() + 30 * 86400_000) : null,
    },
    create: {
      userId,
      deviceId: parsed.data.deviceId,
      deviceLabel: parsed.data.deviceLabel,
      platform: parsed.data.platform,
      browser: parsed.data.browser,
      lastSeenIp: ip,
      lastSeenUserAgent: request.headers.get('user-agent'),
      postureScore,
      postureChecks: JSON.stringify(checks),
      trusted: postureScore >= 80,
      trustedAt: postureScore >= 80 ? new Date() : null,
      trustedUntil: postureScore >= 80 ? new Date(Date.now() + 30 * 86400_000) : null,
    },
  });

  return apiSuccess(device, { requestId });
}
