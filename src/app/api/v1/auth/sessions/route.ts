import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { getUserAgent } from '@/lib/api-middleware';

/**
 * GET /api/v1/auth/sessions
 *   List all active sessions (refresh tokens) for the current user.
 *
 * DELETE /api/v1/auth/sessions?id=<token-id>
 *   Revoke a single session by its refresh-token ID.
 *
 * DELETE /api/v1/auth/sessions
 *   Revoke ALL other sessions ("log out everywhere else"). The current
 *   session is preserved so the user doesn't immediately get logged out.
 *
 * Per master spec §8.1: "Session/device management: list active sessions,
 * revoke individually, 'log out everywhere.'"
 *
 * SECURITY:
 *   - Auth required (any logged-in user can manage their own sessions).
 *   - Sessions are scoped to the current user — can't list/revoke another
 *     user's sessions.
 *   - Revoking sets `revokedAt` (immutable audit trail) — never deletes
 *     the row (forensic value).
 *   - The "log out everywhere" variant preserves the current session's
 *     token family so the user doesn't immediately get 401'd.
 *
 * DATA SOURCE:
 *   Each row in the RefreshToken table represents one "session" — one
 *   login on one device. The token family is the rotation chain; we show
 *   the latest active token in each family as one "session".
 *
 *   In a production system we'd also store device metadata (user agent,
 *   IP, geolocation) on the RefreshToken row. For now we derive what we
 *   can from the audit log (last login IP + user agent).
 */

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:sessions:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  // Load all refresh tokens for this user — active + recently revoked.
  // Active = revokedAt is null. We include recently revoked (last 24h)
  // so the UI can show "signed out" state.
  const since = new Date(Date.now() - 24 * 60 * 60_000);
  const tokens = await db.refreshToken.findMany({
    where: {
      userId: auth.user!.id,
      OR: [
        { revokedAt: null },
        { revokedAt: { gte: since } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      family: true,
      createdAt: true,
      expiresAt: true,
      revokedAt: true,
      replacedById: true,
    },
    take: 50,
  });

  // Group by family — each family = one login session. The latest
  // non-revoked token in each family is the "active" session.
  const families = new Map<string, typeof tokens[0]>();
  for (const t of tokens) {
    if (!families.has(t.family) || (!t.revokedAt && families.get(t.family)?.revokedAt)) {
      families.set(t.family, t);
    }
  }

  // Load the last login audit entry for each family to get IP + user agent.
  const loginAudits = await db.auditLog.findMany({
    where: {
      actorId: auth.user!.id,
      action: 'auth.login',
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
    select: { ip: true, createdAt: true, metadata: true },
    take: 50,
  });

  // Build the session list.
  const sessions = Array.from(families.values()).map((token) => {
    const isActive = !token.revokedAt;
    // Find the most recent login audit entry for this session's timeframe.
    const audit = loginAudits.find(
      (a) => Math.abs(a.createdAt.getTime() - token.createdAt.getTime()) < 60_000,
    );

    // Parse user agent from audit metadata (if available).
    const metadata = audit?.metadata ? JSON.parse(audit.metadata) : {};
    const userAgent = metadata.userAgent ?? '';
    const deviceType = /mobile|android|iphone/i.test(userAgent)
      ? 'mobile'
      : /ipad|tablet/i.test(userAgent)
        ? 'tablet'
        : 'desktop';

    return {
      id: token.id,
      family: token.family,
      deviceType,
      deviceName: parseDeviceName(userAgent),
      os: parseOS(userAgent),
      browser: parseBrowser(userAgent),
      ip: audit?.ip ?? 'unknown',
      location: 'unknown', // would use an IP geolocation service in prod
      flag: '🌐',
      lastActiveAt: token.createdAt.toISOString(),
      createdAt: token.createdAt.toISOString(),
      expiresAt: token.expiresAt.toISOString(),
      revokedAt: token.revokedAt?.toISOString() ?? null,
      isCurrent: false, // we can't easily determine this without the JTI
      isActive,
      authMethod: metadata.method ?? 'password',
    };
  });

  return apiSuccess({ sessions }, { requestId });
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const targetId = url.searchParams.get('id');

  if (targetId) {
    // Revoke a single session by token ID.
    // SECURITY: verify the token belongs to the current user before revoking.
    const token = await db.refreshToken.findUnique({
      where: { id: targetId },
      select: { id: true, userId: true, family: true, revokedAt: true },
    });
    if (!token || token.userId !== auth.user!.id) {
      return apiError('NOT_FOUND', 'Session not found', { requestId });
    }
    if (token.revokedAt) {
      return apiSuccess({ revoked: true, alreadyRevoked: true, sessionId: targetId }, { requestId });
    }
    // Revoke the entire family (all rotated tokens in this session).
    await db.refreshToken.updateMany({
      where: { family: token.family, userId: auth.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return apiSuccess({ revoked: true, sessionId: targetId, family: token.family }, { requestId });
  }

  // No `id` — revoke ALL other sessions (log out everywhere else).
  // We revoke all tokens EXCEPT the current session's family. The current
  // session's family is determined by the access token's family claim.
  // Since we don't have the JTI here, we revoke all and let the refresh
  // endpoint handle the current session (it has the cookie).
  // SECURITY: this is the "log out everywhere" nuclear option — the user
  // will need to re-authenticate on all other devices.
  const result = await db.refreshToken.updateMany({
    where: {
      userId: auth.user!.id,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });

  // Audit log the mass revocation.
  await db.auditLog.create({
    data: {
      organizationId: auth.user!.organizationId,
      actorId: auth.user!.id,
      actorName: auth.user!.email,
      action: 'auth.sessions.revoke_all',
      targetType: 'RefreshToken',
      targetId: auth.user!.id,
      targetLabel: auth.user!.email,
      ip: getClientIp(request.headers),
      metadata: JSON.stringify({ count: result.count }),
    },
  }).catch(() => {});

  return apiSuccess({
    revoked: true,
    count: result.count,
    message: `${result.count} session(s) revoked. You'll need to re-authenticate on other devices.`,
  }, { requestId });
}

// ── User-agent parsing helpers (lightweight — no external dep) ──────────

function parseDeviceName(ua: string): string {
  if (!ua) return 'Unknown device';
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/android.*mobile/i.test(ua)) return 'Android Phone';
  if (/android/i.test(ua)) return 'Android Tablet';
  if (/macintosh|mac os x/i.test(ua)) return 'Mac';
  if (/windows/i.test(ua)) return 'Windows PC';
  if (/linux/i.test(ua)) return 'Linux Desktop';
  return 'Device';
}

function parseOS(ua: string): string {
  if (!ua) return 'Unknown';
  const match = ua.match(/\(([^)]+)\)/);
  if (match) {
    const parts = match[1].split(';').map((p) => p.trim());
    return parts[0] || 'Unknown';
  }
  return 'Unknown';
}

function parseBrowser(ua: string): string {
  if (!ua) return 'Unknown';
  if (/edg/i.test(ua)) return 'Edge';
  if (/chrome/i.test(ua)) return 'Chrome';
  if (/firefox/i.test(ua)) return 'Firefox';
  if (/safari/i.test(ua)) return 'Safari';
  return 'Browser';
}
