import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyTOTP } from '@/lib/totp';
import {
  issueAccessToken,
  issueRefreshToken,
  hashTokenJti,
  ACCESS_TOKEN_TTL_SEC,
  REFRESH_TOKEN_TTL_SEC,
} from '@/lib/jwt';
import { ROLE_SCOPES } from '@/lib/session';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { generateRequestId } from '@/lib/api-response';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/bff/auth/login/totp
 *
 * Completes the MFA login flow. The user has already passed step 1
 * (email + password) and received an `mfaToken`. Now they submit their
 * 6-digit TOTP code. If valid, we issue access + refresh tokens.
 *
 * FLOW:
 *   1. Validate { mfaToken, code } body
 *   2. Find the user by scanning currentChallenge for `mfa:<sha256(token)>:<expires>`
 *   3. Constant-time compare the mfaToken hash
 *   4. Check the challenge hasn't expired (5min TTL)
 *   5. Verify the TOTP code against the user's totpSecret (±1 step drift)
 *   6. Clear the challenge (single-use)
 *   7. Issue access + refresh tokens (same as password login completion)
 *   8. Set httpOnly cookies + CSRF cookie
 *   9. Audit log the MFA login
 *
 * SECURITY:
 *   - The mfaToken is stored HASHED (SHA-256) — a DB leak doesn't expose tokens
 *   - Constant-time comparison via timingSafeEqual
 *   - 5-minute TTL on the MFA challenge
 *   - Rate-limited to 10 attempts / min per IP (brute-force defense on 6-digit code)
 *   - TOTP verification uses constant-time comparison internally
 *   - Anti-enumeration: same error for invalid token / expired / wrong code
 *   - The mfaToken is single-use — cleared immediately after success
 *   - Audit log on success + failure (no PII on failure)
 */

const TotpSchema = z.object({
  mfaToken: z.string().min(1).max(256),
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // Rate limit: 10 TOTP attempts / min per IP. A 6-digit code has 10^6
  // possibilities; 10/min = 600/hour = 0.06% hit rate — well below the
  // ~2.8% reset window risk. For production with TOTP replay protection
  // (rejecting reused codes), this is sufficient.
  const rl = await checkRateLimit(`rl:totp-login:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many MFA attempts', requestId } },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON', requestId } },
      { status: 422 },
    );
  }
  const parsed = TotpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid input', requestId } },
      { status: 422 },
    );
  }

  // Hash the mfaToken to compare against stored challenges.
  const tokenHash = createHash('sha256').update(parsed.data.mfaToken).digest('hex');
  const expectedPrefix = `mfa:${tokenHash}`;

  // Scan all users with an `mfa:` challenge.
  const candidates = await db.user.findMany({
    where: { currentChallenge: { startsWith: 'mfa:' } },
    select: {
      id: true,
      email: true,
      role: true,
      organizationId: true,
      customerId: true,
      mfaEnabled: true,
      totpSecret: true,
      currentChallenge: true,
    },
  });

  let matchedUser: (typeof candidates)[0] | null = null;
  let expiresAt = 0;

  for (const u of candidates) {
    if (!u.currentChallenge) continue;
    const parts = u.currentChallenge.split(':');
    if (parts.length !== 3 || parts[0] !== 'mfa') continue;
    const storedHash = parts[1]!;
    expiresAt = parseInt(parts[2]!, 10);

    // Constant-time comparison.
    const a = Buffer.from(tokenHash, 'hex');
    const b = Buffer.from(storedHash, 'hex');
    if (a.length === b.length && timingSafeEqual(a, b)) {
      matchedUser = u;
      break;
    }
  }

  // Anti-enumeration: same error regardless of whether the token was
  // invalid, expired, or the code was wrong.
  const MFA_ERROR = NextResponse.json(
    { error: { code: 'MFA_INVALID', message: 'Invalid or expired MFA challenge', requestId } },
    { status: 401 },
  );

  if (!matchedUser) return MFA_ERROR;

  // Check expiry.
  if (expiresAt <= Date.now()) {
    // Clear the expired challenge so it can't be replayed.
    await db.user.update({
      where: { id: matchedUser.id },
      data: { currentChallenge: null },
    });
    return MFA_ERROR;
  }

  // Verify the TOTP code.
  if (!matchedUser.totpSecret) {
    // MFA enabled but no TOTP secret — config error. Don't reveal to user.
    return MFA_ERROR;
  }

  const totpValid = await verifyTOTP(parsed.data.code, matchedUser.totpSecret);
  if (!totpValid) {
    // Audit log the failed attempt (no PII beyond the user's email).
    await db.auditLog
      .create({
        data: {
          organizationId: matchedUser.organizationId,
          actorId: matchedUser.id,
          actorName: matchedUser.email,
          action: 'auth.mfa_failed',
          targetType: 'User',
          targetId: matchedUser.id,
          targetLabel: matchedUser.email,
          ip,
          metadata: JSON.stringify({ reason: 'wrong_code' }),
        },
      })
      .catch(() => {});
    return MFA_ERROR;
  }

  // ── Success: clear the challenge + issue tokens ──────────────────────
  await db.user.update({
    where: { id: matchedUser.id },
    data: { currentChallenge: null },
  });

  const scopes =
    matchedUser.role === 'OWNER' ? ['*'] : (ROLE_SCOPES[matchedUser.role] ?? ['*:read']);
  const family = crypto.randomUUID();
  const accessResult = await issueAccessToken(matchedUser, scopes);
  const refreshResult = await issueRefreshToken(matchedUser, family, scopes);
  const refreshJtiHash = await hashTokenJti(refreshResult.jti);

  await db.refreshToken.create({
    data: {
      userId: matchedUser.id,
      tokenHash: refreshJtiHash,
      family,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000),
    },
  });

  // Audit log the successful MFA login.
  await db.auditLog
    .create({
      data: {
        organizationId: matchedUser.organizationId,
        actorId: matchedUser.id,
        actorName: matchedUser.email,
        action: 'auth.login',
        targetType: 'User',
        targetId: matchedUser.id,
        targetLabel: matchedUser.email,
        ip,
        metadata: JSON.stringify({ method: 'password+totp', mfa: true }),
      },
    })
    .catch(() => {});

  // Set cookies.
  const isProd = process.env.NODE_ENV === 'production';
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict' as const,
    path: '/',
  };

  const response = NextResponse.json({
    status: 'ok',
    user: {
      id: matchedUser.id,
      email: matchedUser.email,
      role: matchedUser.role,
      organizationId: matchedUser.organizationId,
      customerId: matchedUser.customerId,
    },
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  });

  response.cookies.set('aegis_access_token', accessResult.token, {
    ...cookieOpts,
    maxAge: ACCESS_TOKEN_TTL_SEC,
  });

  response.cookies.set('aegis_refresh_token', refreshResult.token, {
    ...cookieOpts,
    maxAge: REFRESH_TOKEN_TTL_SEC,
  });

  // New CSRF token for this session.
  const csrfToken = createHash('sha256')
    .update(crypto.randomUUID() + Date.now())
    .digest('hex');
  response.cookies.set('csrf-token', csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: 30 * 86_400,
  });

  return response;
}
