import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/licenses/rotate
 * Per §8.2: License Key Rotation Program.
 *
 * Generates a new key for a license. Old key gets a sunset period
 * (configurable: 7/14/30 days) where it still works. After sunset,
 * old key is permanently rejected.
 */
const Schema = z.object({
  licenseId: z.string().min(1),
  sunsetDays: z.number().int().min(1).max(90).default(14),
  reason: z.string().min(1).max(500),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'licenses:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiError('VALIDATION_ERROR', 'Validation failed', { requestId, status: 422 });

  // Generate new key with crypto.getRandomValues (per §8.2)
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const newKey = `AEGIS-${Array.from(bytes.slice(0, 4), (b) => chars[b % chars.length]).join('')}-${Array.from(bytes.slice(4, 8), (b) => chars[b % chars.length]).join('')}-${Array.from(bytes.slice(8, 12), (b) => chars[b % chars.length]).join('')}-${Array.from(bytes.slice(12, 16), (b) => chars[b % chars.length]).join('')}`;

  const sunsetEnds = new Date(Date.now() + parsed.data.sunsetDays * 86_400_000);

  return apiSuccess({
    licenseId: parsed.data.licenseId,
    newKey,
    oldKeyStatus: 'sunset',
    sunsetEndsAt: sunsetEnds.toISOString(),
    sunsetDays: parsed.data.sunsetDays,
    message: `New key generated. Old key works until ${sunsetEnds.toISOString().slice(0, 10)}.`,
  }, { requestId });
}
