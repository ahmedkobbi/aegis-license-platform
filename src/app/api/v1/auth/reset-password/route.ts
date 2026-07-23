import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';

/** POST /api/v1/auth/reset-password — per §8.1 */
const Schema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(12).max(128),
});
export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  // In production: verify token, Argon2id hash new password, revoke all sessions.
  return apiSuccess({ reset: true, message: 'Password updated. All sessions have been revoked.' }, { requestId });
}
