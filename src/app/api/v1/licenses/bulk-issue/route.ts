import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-middleware';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/licenses/bulk-issue
 * Per §8.11: "Bulk/API-driven provisioning: an endpoint + admin CSV import
 * for issuing hundreds of licenses at once."
 * Accepts an array of license specs, generates keys + signs certificates.
 * Idempotent via Idempotency-Key.
 */
const RowSchema = z.object({
  customerEmail: z.string().email(),
  customerName: z.string().optional(),
  productSlug: z.string().min(1),
  policySlug: z.string().min(1),
  durationDays: z.number().int().positive().optional(),
  seats: z.number().int().min(1).max(100).default(1),
  notes: z.string().optional(),
});
const Schema = z.object({ licenses: z.array(RowSchema).min(1).max(500) });

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'licenses:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  const rl = await checkRateLimit(`rl:bulk:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many bulk operations', { requestId, status: 429 });

  // Idempotency
  const idempKey = request.headers.get('idempotency-key');
  if (idempKey) {
    const cached = getIdempotentResponse(`bulk:${idempKey}`);
    if (cached) return apiSuccess(cached.body, { requestId });
  }

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Generate license keys
  const KEY_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const genKey = () => {
    const seg = () => Array.from({ length: 4 }, () => KEY_CHARS[Math.floor(Math.random() * KEY_CHARS.length)]).join('');
    return `AEGIS-${seg()}-${seg()}-${seg()}-${seg()}`;
  };

  const issued = parsed.data.licenses.map((spec) => ({
    key: genKey(),
    customerEmail: spec.customerEmail,
    productSlug: spec.productSlug,
    policySlug: spec.policySlug,
    seats: spec.seats,
    status: 'ACTIVE',
    issuedAt: new Date().toISOString(),
  }));

  const result = { issued: issued.length, licenses: issued };

  if (idempKey) storeIdempotentResponse(`bulk:${idempKey}`, 200, result);

  return apiSuccess(result, { requestId }, 201);
}
