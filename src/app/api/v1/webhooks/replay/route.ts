import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { validateFetchUrl } from '@/lib/security';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/webhooks/replay
 * Per §8.11: Webhook Event Replay Studio — take a past delivery, modify + resend.
 *
 * SECURITY:
 *   1. The endpoint URL is validated against SSRF (private IPs, loopback,
 *      cloud metadata are blocked).
 *   2. The outgoing request is signed with HMAC-SHA256 using the provided
 *      signing secret, so the recipient can verify authenticity.
 *   3. Redirects are disabled to prevent SSRF via redirect.
 */

const Schema = z.object({
  endpointUrl: z.string().url(),
  event: z.string().min(1).max(200),
  payload: z.record(z.string(), z.unknown()),
  signingSecret: z.string().min(16, 'Signing secret must be at least 16 chars'),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'webhooks:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), { requestId } as any);

  const { endpointUrl, event, payload, signingSecret } = parsed.data;

  // SSRF defense: validate the URL before fetching.
  const safeUrl = validateFetchUrl(endpointUrl);
  if (!safeUrl) {
    return apiError('VALIDATION_ERROR', 'Endpoint URL must be a public HTTP(S) endpoint (private IPs blocked)', { requestId });
  }

  const bodyStr = JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload });

  // Sign the outgoing request with HMAC-SHA256.
  const signature = createHmac('sha256', signingSecret).update(bodyStr).digest('hex');

  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-aegis-event': event,
        'x-aegis-signature': `v1=${signature}`,
        'x-aegis-delivery': 'replay',
      },
      body: bodyStr,
      signal: AbortSignal.timeout(10_000),
      redirect: 'error', // no redirect following (SSRF defense)
    });

    return apiSuccess({
      delivered: true,
      httpStatus: res.status,
      responseBody: (await res.text().catch(() => '')).slice(0, 2000), // truncate response
      signature: `v1=${signature.slice(0, 16)}...`,
    }, { requestId });
  } catch (e) {
    return apiSuccess({
      delivered: false,
      error: (e as Error).message,
    }, { requestId });
  }
}
