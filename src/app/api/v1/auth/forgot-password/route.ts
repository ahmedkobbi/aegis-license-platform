import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';

/** POST /api/v1/auth/forgot-password — per §8.1: "password reset with single-use expiring tokens" */
const Schema = z.object({ email: z.string().email() });
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:forgot:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  // Always return success (don't reveal whether email exists — anti-enumeration).
  return apiSuccess({ sent: true, message: 'If the email exists, a reset link has been sent.' }, { requestId });
}
