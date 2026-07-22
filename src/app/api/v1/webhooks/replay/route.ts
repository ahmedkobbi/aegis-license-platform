import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';

/**
 * POST /api/v1/webhooks/replay
 * Per §8.11: Webhook Event Replay Studio — take a past delivery, modify + resend.
 */
const Schema = z.object({
  endpointUrl: z.string().url(),
  event: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  signingSecret: z.string().min(1),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiError('VALIDATION_ERROR', 'Validation failed', { requestId, status: 422 });

  // In production: sign with HMAC-SHA256 + send via fetch with exponential backoff.
  const { endpointUrl, event, payload } = parsed.data;

  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-aegis-event': event },
      body: JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload }),
      signal: AbortSignal.timeout(10_000),
    });

    return apiSuccess({
      delivered: true,
      httpStatus: res.status,
      responseBody: await res.text().catch(() => ''),
    }, { requestId });
  } catch (e) {
    return apiSuccess({
      delivered: false,
      error: (e as Error).message,
    }, { requestId });
  }
}
