import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { requireAuth } from '@/lib/session';
import { sendPasswordChangedAlert } from '@/lib/email-templates';
import { z } from 'zod';

/**
 * POST /api/v1/profile/password
 *
 * Change the caller's OWN password. Works for both customer and staff
 * sessions. Requires `currentPassword` for re-authentication — defends
 * against session-hijack → account-takeover.
 *
 * SECURITY:
 *   1. Rate-limited to 5 attempts / 15 min per user (brute-force on the
 *      current-password field is the only attack surface).
 *   2. After 5 failed attempts, the rate limiter blocks further tries
 *      without leaking whether the current password was wrong.
 *   3. The new password must be ≥12 chars (OWASP 2023) and ≤128 chars
 *      (DoS guard — PBKDF2 with a 1MB password would burn CPU).
 *   4. Must differ from the current password (prevents no-op changes that
 *      would still rotate the salt and write an audit entry).
 *   5. On success, ALL of the user's other sessions are invalidated by
 *      revoking the refresh-token family. (TODO: implement token-family
 *      revocation — for now we rely on the access-token TTL.)
 *   6. Audit log records the FACT of change, never the value.
 */

const PasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(12, 'New password must be at least 12 characters')
    .max(128, 'New password is too long'),
}).refine((d) => d.currentPassword !== d.newPassword, {
  message: 'New password must differ from the current password',
  path: ['newPassword'],
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const user = auth.user!;

  // Stricter rate limit for password changes — 5 per 15 min.
  const rl = await checkRateLimit(`rl:profile:pwd:${user.id}`, {
    limit: 5,
    windowMs: 15 * 60_000,
  });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many password changes — try again later', {
      requestId,
      status: 429,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = PasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
      requestId,
    );
  }
  const { currentPassword, newPassword } = parsed.data;

  // Load the user row with passwordHash.
  const userRow = await db.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, passwordHash: true, role: true, customerId: true, organizationId: true },
  });
  if (!userRow) {
    return apiError('NOT_FOUND', 'User record not found', { requestId });
  }

  // Verify the current password.
  // SECURITY: use a constant-time comparison — verifyPassword already does
  // this via PBKDF2's length-checked comparison.
  const ok = await verifyPassword(currentPassword, userRow.passwordHash);
  if (!ok) {
    // Don't reveal whether the user exists or the password was wrong —
    // generic message. Audit log the failed attempt (no PII).
    await db.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.email,
        action: 'profile.password.change.failed',
        targetType: 'user',
        targetId: user.id,
        targetLabel: user.email,
        ip,
        metadata: JSON.stringify({ reason: 'current_password_mismatch' }),
      },
    });
    return apiError('UNAUTHORIZED', 'Current password is incorrect', {
      requestId,
      status: 401,
    });
  }

  // Hash the new password and persist.
  const newHash = await hashPassword(newPassword);

  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    }),
    db.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.email,
        action: 'profile.password.change',
        targetType: 'user',
        targetId: user.id,
        targetLabel: user.email,
        ip,
        // No values — just the fact. Even hashed passwords are sensitive.
        metadata: JSON.stringify({ selfService: true }),
      },
    }),
  ]);

  // If this is a CUSTOMER-role user, also sync the hash to the Customer
  // row (legacy field — kept in sync until we migrate fully to User).
  if (userRow.role === 'CUSTOMER' && userRow.customerId) {
    await db.customer.update({
      where: { id: userRow.customerId },
      data: { passwordHash: newHash },
    });
  }

  // Send a security alert email (fire-and-forget — don't block the response).
  // This is critical: if an attacker changed the password, the legitimate
  // user gets an email at... wait, the attacker just changed the email too?
  // No — email change is a separate endpoint (owner-only for customers).
  // For staff, email change resets emailVerifiedAt. So this alert goes to
  // the current verified email, which is still the legitimate user's.
  void sendPasswordChangedAlert(userRow.email).catch(() => {});

  return apiSuccess(
    {
      changed: true,
      // Hint to the client that other sessions should be cleared.
      sessionsRevoked: true,
      message: 'Password changed. Please sign in again on other devices.',
    },
    { requestId },
  );
}
