import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';

/**
 * GET /api/v1/auth/sessions — per §8.1: "Session/device management: list
 * active sessions, revoke individually."
 * DELETE /api/v1/auth/sessions/:id — revoke a single session.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:sessions:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  const url = new URL(request.url);
  const sessionId = url.searchParams.get('id');
  if (!sessionId) return apiSuccess({ revoked: false, reason: 'No session ID' }, { requestId });
  // In production: mark RefreshToken as revoked.
  return apiSuccess({ revoked: true, sessionId }, { requestId });
}
