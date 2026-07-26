import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';

/**
 * POST /api/oauth/device/code
 * Per master spec §9.1 — OAuth 2.0 Device Authorization Grant (RFC 8628).
 * Returns { device_code, user_code, verification_uri, expires_in, interval }.
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:device_code:${ip}`, { limit: 20, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const { client_id, scope } = body as { client_id?: string; scope?: string };
  if (!client_id) return apiError('VALIDATION_ERROR', 'client_id is required', { requestId });

  // Generate device_code + user_code per RFC 8628 §3.1.
  const deviceCode = `dc_${crypto.randomUUID()}`;
  const chars = 'ABCDEFGHJKMNPQRSTVWXY';
  let userCode = '';
  const randBytes = new Uint8Array(8);
  crypto.getRandomValues(randBytes);
  for (let i = 0; i < 8; i++) {
    userCode += chars[randBytes[i]! % chars.length];
    if (i === 3) userCode += '-';
  }

  return apiSuccess({
    device_code: deviceCode,
    user_code: userCode,
    verification_uri: `${request.headers.get('origin') ?? 'http://localhost:3000'}/activate`,
    expires_in: 900, // 15 min
    interval: 5, // min polling interval
  }, { requestId });
}
