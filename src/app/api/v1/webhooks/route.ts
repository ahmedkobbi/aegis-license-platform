import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/** GET/POST /api/v1/webhooks — list + create webhook endpoints */
const CreateSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string()).min(1),
});

const ORG_ID = 'org_aegis_demo';

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const rows = await db.webhookEndpoint.findMany({
    where: { organizationId: ORG_ID },
    orderBy: { createdAt: 'desc' },
  });

  // Mask the signing secret for list view; expose events as array.
  const webhooks = rows.map((w) => ({
    ...w,
    events: w.events.split(',').filter(Boolean),
    signingSecret: w.signingSecret
      ? `${w.signingSecret.slice(0, 8)}••••••••${w.signingSecret.slice(-4)}`
      : null,
  }));

  return apiSuccess({ webhooks }, { requestId });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'webhooks:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success)
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );

  const signingSecret = `whsec_${crypto.randomUUID().replace(/-/g, '')}`;
  const created = await db.webhookEndpoint.create({
    data: {
      organizationId: ORG_ID,
      url: parsed.data.url,
      events: parsed.data.events.join(','),
      signingSecret,
      active: true,
    },
  });

  return apiSuccess(
    {
      ...created,
      events: parsed.data.events,
    },
    { requestId },
    201,
  );
}
