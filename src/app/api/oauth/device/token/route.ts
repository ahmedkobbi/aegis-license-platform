import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';

/**
 * POST /api/oauth/device/token
 * Per RFC 8628 §3.4 — poll for the access token after user approval.
 * Returns 400 with error=authorization_pending until the user approves.
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:device_token:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  const formData = await request.formData().catch(() => null);
  const body = formData
    ? {
        grant_type: formData.get('grant_type'),
        device_code: formData.get('device_code'),
      }
    : await request.json().catch(() => ({}));

  const { grant_type, device_code } = body as { grant_type?: string; device_code?: string };

  if (grant_type !== 'urn:ietf:params:oauth:grant-type:device_code') {
    return Response.json({ error: 'invalid_grant', error_description: 'Invalid grant_type' }, { status: 400 });
  }
  if (!device_code) {
    return Response.json({ error: 'invalid_request', error_description: 'device_code is required' }, { status: 400 });
  }

  // Demo: return authorization_pending for the first 2 polls, then succeed.
  // In production: check the stored device_code record's status.
  const pollCount = (request.headers.get('x-poll-count') ?? '0') as string;
  if (Number(pollCount) < 2) {
    return Response.json({ error: 'authorization_pending', error_description: 'The user has not yet approved the request' }, { status: 400 });
  }

  return apiSuccess({
    access_token: `at_${crypto.randomUUID()}`,
    refresh_token: `rt_${crypto.randomUUID()}`,
    token_type: 'Bearer' as const,
    expires_in: 900,
  }, { requestId });
}
