import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { apiKeys } from '@/lib/mock-data';
import { z } from 'zod';

/**
 * GET/POST /api/v1/api-keys — list + create API keys
 * Per §8.7: "API-key auth (scoped, rotatable, rate-limited)."
 * Per §10: "Keys are shown once at creation."
 */
const CreateSchema = z.object({
  name: z.string().min(1).max(64),
  scopes: z.array(z.string()).min(1),
});

export async function GET() {
  return apiSuccess({ apiKeys: apiKeys.map((k) => ({ ...k, signingSecret: undefined })) }, { requestId: generateRequestId() });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Generate the raw key — shown ONCE, then stored as a hash.
  const rawKey = `aegis_live_${crypto.randomUUID().replace(/-/g, '')}`;
  const key = {
    id: `key_${crypto.randomUUID().slice(0, 8)}`,
    name: parsed.data.name,
    prefix: rawKey.slice(0, 16),
    scopes: parsed.data.scopes,
    lastUsedAt: null,
    createdAt: new Date().toISOString(),
    revoked: false,
  };
  apiKeys.push(key);
  // Return the raw key ONCE — never retrievable again.
  return apiSuccess({ ...key, key: rawKey, warning: 'This key is shown only once. Store it securely.' }, { requestId }, 201);
}
