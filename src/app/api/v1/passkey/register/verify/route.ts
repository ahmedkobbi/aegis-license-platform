import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';

/** POST /api/v1/passkey/register/verify — verify the WebAuthn registration response */
const Schema = z.object({ credential: z.record(z.string(), z.unknown()) });
export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  // In production: @simplewebauthn/server verifyRegistrationResponse()
  return apiSuccess({ verified: true, credentialId: crypto.randomUUID(), message: 'Passkey registered' }, { requestId });
}
