import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';

/**
 * POST /api/v1/webhooks/simulate
 * #6: Webhook Event Simulator — compose + send a test event to any URL.
 */
const Schema = z.object({
  endpointUrl: z.string().url(),
  event: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  signingSecret: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiError('VALIDATION_ERROR', 'Validation failed', { requestId, status: 422 });

  const { endpointUrl, event, payload } = parsed.data;
  const eventBody = JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload });

  try {
    const start = Date.now();
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-aegis-event': event },
      body: eventBody,
      signal: AbortSignal.timeout(10_000),
    });
    const responseTime = Date.now() - start;
    const responseBody = await res.text().catch(() => '');

    return apiSuccess({
      delivered: res.ok,
      httpStatus: res.status,
      responseTimeMs: responseTime,
      responseBody: responseBody.slice(0, 2000),
      responseHeaders: Object.fromEntries(res.headers.entries()),
    }, { requestId });
  } catch (e) {
    return apiSuccess({
      delivered: false,
      error: (e as Error).message,
      responseTimeMs: 0,
    }, { requestId });
  }
}
