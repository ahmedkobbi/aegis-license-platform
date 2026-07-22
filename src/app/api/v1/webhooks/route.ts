import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { webhookEndpoints } from '@/lib/mock-data';
import { z } from 'zod';

/** GET/POST /api/v1/webhooks — list + create webhook endpoints */
const CreateSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string()).min(1),
});

export async function GET() {
  return apiSuccess({ webhooks: webhookEndpoints }, { requestId: generateRequestId() });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  const signingSecret = `whsec_${crypto.randomUUID().replace(/-/g, '')}`;
  const webhook = { id: `whk_${crypto.randomUUID().slice(0, 8)}`, ...parsed.data, active: true, signingSecret, createdAt: new Date().toISOString() };
  webhookEndpoints.push(webhook as never);
  return apiSuccess(webhook, { requestId }, 201);
}
