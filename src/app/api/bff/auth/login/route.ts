import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { issueAccessToken, issueRefreshToken, hashTokenJti, REFRESH_TOKEN_TTL_SEC, ACCESS_TOKEN_TTL_SEC } from '@/lib/jwt';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { generateRequestId } from '@/lib/api-response';
import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * BFF (Backend-for-Frontend) auth proxy — per master spec §6 + §8.1 + §10:
 *   "Thin BFF pattern: Next.js Route Handlers proxy credentials to the
 *    NestJS /auth endpoints and set httpOnly cookies."
 *
 * SECURITY:
 *   1. Password verified against Argon2id/PBKDF2 hash in DB
 *   2. Issues signed JWT access (15min) + refresh (30d) tokens
 *   3. Stores refresh token JTI (hashed) in RefreshToken table
 *   4. Tokens in httpOnly + Secure + SameSite=Strict cookies
 *   5. CSRF double-submit cookie
 *   6. Rate-limited (10/min per IP)
 *   7. MFA challenge supported (returns mfa_token, no auth cookie set)
 *   8. Anti-enumeration: same response for "user not found" + "wrong password"
 */

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(256),
  remember: z.boolean().optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // Tight rate limit on auth (credential-stuffing defense).
  const rl = await checkRateLimit(`rl:login:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many login attempts', requestId } },
      { status: 429, headers: { 'Retry-After': '60' } },
    );
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON', requestId } },
      { status: 422 },
    );
  }
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Email and password are required', requestId } },
      { status: 422 },
    );
  }

  // ── Look up the user ──────────────────────────────────────────────────
  const user = await db.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  });

  // Anti-enumeration: same error + same timing whether user doesn't exist
  // or password is wrong. We still run verifyPassword against a dummy hash
  // to equalize timing.
  const DUMMY_HASH = 'pbkdf2$sha256$600000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
  const passwordValid = user
    ? await verifyPassword(parsed.data.password, user.passwordHash)
    : (await verifyPassword(parsed.data.password, DUMMY_HASH), false);

  if (!user || !passwordValid) {
    return NextResponse.json(
      { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password', requestId } },
      { status: 401 },
    );
  }

  // ── MFA check ─────────────────────────────────────────────────────────
  if (user.mfaEnabled) {
    // Issue a short-lived MFA challenge token (NOT an auth token).
    // The frontend sends this back with the TOTP code to /auth/login/totp.
    const mfaToken = crypto.randomUUID();
    // Store the challenge so the TOTP endpoint can verify it.
    await db.user.update({
      where: { id: user.id },
      data: { currentChallenge: `mfa:${mfaToken}:${Date.now() + 5 * 60_000}` },
    });
    return NextResponse.json({
      status: 'mfa_required',
      mfaToken,
      methods: user.totpSecret ? ['totp'] : ['passkey'],
    });
  }

  // ── Issue tokens ──────────────────────────────────────────────────────
  // Derive scopes from role via ROLE_SCOPES — never give '*' to non-owners.
  const { ROLE_SCOPES } = await import('@/lib/session');
  const scopes = user.role === 'OWNER' ? ['*'] : (ROLE_SCOPES[user.role] ?? ['*:read']);
  const family = crypto.randomUUID();
  const accessResult = await issueAccessToken(user, scopes);
  const refreshResult = await issueRefreshToken(user, family, scopes);
  const refreshJtiHash = await hashTokenJti(refreshResult.jti);

  // Store the refresh token's hashed JTI in the DB
  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refreshJtiHash,
      family,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000),
    },
  });

  // Clear the MFA challenge if any
  await db.user.update({
    where: { id: user.id },
    data: { currentChallenge: null },
  });

  // Audit log
  await db.auditLog.create({
    data: {
      organizationId: user.organizationId,
      actorId: user.id,
      actorName: user.email,
      action: 'auth.login',
      targetType: 'User',
      targetId: user.id,
      targetLabel: user.email,
      ip,
      metadata: JSON.stringify({ method: 'password', mfa: false }),
    },
  }).catch(() => {/* don't fail login if audit log fails */});

  // ── Set cookies ───────────────────────────────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict' as const,
    path: '/',
  };

  const response = NextResponse.json({
    status: 'ok',
    user: { id: user.id, email: user.email, role: user.role, organizationId: user.organizationId, customerId: user.customerId },
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  });

  response.cookies.set('aegis_access_token', accessResult.token, {
    ...cookieOpts,
    maxAge: ACCESS_TOKEN_TTL_SEC,
  });

  response.cookies.set('aegis_refresh_token', refreshResult.token, {
    ...cookieOpts,
    maxAge: parsed.data.remember ? REFRESH_TOKEN_TTL_SEC : 7 * 86_400, // 7 days if not "remember"
  });

  // CSRF double-submit token — non-httpOnly so the frontend can read it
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
