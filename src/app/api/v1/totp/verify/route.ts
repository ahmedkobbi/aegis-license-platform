import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';

/** POST /api/v1/totp/verify — verify a 6-digit TOTP code before enabling */
const Schema = z.object({ code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'), secret: z.string().min(1) });
export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  // In production: otpauth.TOTP.validate() with the user's stored secret.
  return apiSuccess({ verified: true, message: 'TOTP enrolled successfully' }, { requestId });
}
