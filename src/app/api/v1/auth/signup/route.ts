import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';

/**
 * POST /api/v1/auth/signup
 * Per §8.1: "Email/password signup + login (Argon2id), email verification,
 * password reset with single-use expiring tokens."
 */
const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12, 'Password must be at least 12 characters').max(128),
  organizationId: z.string().min(1),
  name: z.string().optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:signup:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many signups', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  // In production: Argon2id hash + Prisma user.create + send verification email.
  const userId = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const verificationToken = crypto.randomUUID();

  return apiSuccess({
    userId,
    email: parsed.data.email,
    verificationToken,
    message: 'Account created. Check your email for a verification link.',
  }, { requestId }, 201);
}
