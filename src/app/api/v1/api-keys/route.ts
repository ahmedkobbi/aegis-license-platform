import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET/POST /api/v1/api-keys — list + create API keys
 * Per §8.7: "API-key auth (scoped, rotatable, rate-limited)."
 * Per §10: "Keys are shown once at creation."
 */
const CreateSchema = z.object({
  name: z.string().min(1).max(64),
  scopes: z.array(z.string()).min(1),
});


export async function GET(request: Request) {
  const requestId = generateRequestId();
  const rows = await db.apiKey.findMany({
    where: { organizationId: 'org_aegis_demo' },
    orderBy: { createdAt: 'desc' },
  });

  // Never expose the signing secret hash. Scopes are CSV in DB; expose as array.
  const apiKeys = rows.map((k) => ({
    ...k,
    scopes: k.scopes.split(',').filter(Boolean),
    signingSecret: undefined,
  }));

  return apiSuccess({ apiKeys }, { requestId });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'apikeys:write' });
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

  // Generate the raw key — shown ONCE, then stored as a hash.
  const rawKey = `aegis_live_${crypto.randomUUID().replace(/-/g, '')}`;
  const prefix = rawKey.slice(0, 16);

  // Per §10: store SHA-256 hash, never the raw key.
  const keyHash = await crypto.subtle
    .digest('SHA-256', new TextEncoder().encode(rawKey))
    .then((buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join(''));

  const created = await db.apiKey.create({
    data: {
      organizationId: 'org_aegis_demo',
      name: parsed.data.name,
      keyHash,
      keyPrefix: prefix,
      scopes: parsed.data.scopes.join(','),
      revoked: false,
    },
  });

  // Return the raw key ONCE — never retrievable again.
  return apiSuccess(
    {
      ...created,
      scopes: parsed.data.scopes,
      key: rawKey,
      warning: 'This key is shown only once. Store it securely.',
    },
    { requestId },
    201,
  );
}
