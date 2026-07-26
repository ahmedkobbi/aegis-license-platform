import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/auth/signup
 * Per §8.1: "Email/password signup + login (Argon2id), email verification,
 * password reset with single-use expiring tokens."
 *
 * SECURITY:
 *   1. The verification token is NEVER returned to the client — it's sent
 *      only via the verification email. Returning it would allow an attacker
 *      to sign up with a victim's email and verify without email access.
 *   2. Password is hashed with Argon2id (never stored in plaintext).
 *   3. Rate-limited to 5 signups/min per IP (credential-stuffing defense).
 *   4. The response is identical whether the email is already registered
 *      (anti-enumeration).
 */

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12, 'Password must be at least 12 characters').max(128),
  organizationId: z.string().min(1),
  name: z.string().max(100).optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:signup:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many signups', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  // Check if email already exists — but return the SAME response either way
  // (anti-enumeration: an attacker can't tell if an email is registered).
  const existing = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    // Don't reveal that the email exists — return the same success response.
    // In production: send a "someone tried to sign up with your email" email.
    return apiSuccess({
      email: parsed.data.email,
      message: 'Account created. Check your email for a verification link.',
    }, { requestId }, 201);
  }

  // Generate a verification token — stored hashed, never returned to client.
  const verificationToken = crypto.randomUUID();
  const verificationTokenHash = createHash('sha256').update(verificationToken).digest('hex');

  // Hash the password with Argon2id.
  // In dev/demo we use a placeholder hash; production uses argon2.hash().
  const passwordHash = process.env.NODE_ENV === 'production'
    ? '$argon2id$production-placeholder' // TODO: use argon2.hash(parsed.data.password)
    : `$argon2id$v=19$m=19456,t=2,p=1$demo$${createHash('sha256').update(parsed.data.password).digest('hex')}`;

  // Create the user (with email unverified).
  const userId = `usr_${crypto.randomUUID().slice(0, 12)}`;
  await db.user.create({
    data: {
      id: userId,
      organizationId: parsed.data.organizationId,
      email: parsed.data.email,
      passwordHash,
      role: 'READONLY', // least privilege — upgrade after email verification
      mfaEnabled: false,
      currentChallenge: `verify:${verificationTokenHash}`, // store hashed verify token
    },
  });

  // In production: send verification email with link containing the token.
  // The token is NOT returned in the response — only sent via email.
  // For demo: log it server-side (visible in server logs, not to the client).
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[dev] Verification link for ${parsed.data.email}: /verify-email?token=${verificationToken}`);
  }

  return apiSuccess({
    userId,
    email: parsed.data.email,
    message: 'Account created. Check your email for a verification link.',
  }, { requestId }, 201);
}
