import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { verifyAuthenticationResponse } from '@/lib/webauthn';
import { db } from '@/lib/db';
import { issueAccessToken, issueRefreshToken, hashTokenJti, ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_SEC } from '@/lib/jwt';
import { z } from 'zod';
import { createHash } from 'node:crypto';

/**
 * POST /api/v1/passkey/auth/verify
 *
 * Verifies a WebAuthn authentication response (assertion):
 *   1. Decodes the assertion (authData + signature + clientDataJSON)
 *   2. Looks up the credential by ID
 *   3. Verifies the signature against the stored public key
 *   4. Checks the counter (clone detection)
 *   5. Issues signed JWT access + refresh tokens
 *   6. Stores the refresh token JTI in the DB
 *   7. Updates the credential's counter + lastUsedAt
 *
 * SECURITY:
 *   - Signature verified via Web Crypto (constant-time)
 *   - Counter must increase (clone detection)
 *   - Origin + RP ID verified
 *   - Rate-limited (10/min per IP)
 *   - Audit log on success + failure
 */

const Schema = z.object({
  credential: z.object({
    id: z.string(),
    rawId: z.string(),
    type: z.literal('public-key'),
    response: z.object({
      authenticatorData: z.string(),
      clientDataJSON: z.string(),
      signature: z.string(),
      userHandle: z.string().optional(),
    }),
  }),
  // The challenge that was sent in the options — verified against clientDataJSON
  challenge: z.string(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:passkey-auth:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Look up the credential by ID
  const credentialId = parsed.data.credential.id;
  const storedCredential = await db.passkeyCredential.findUnique({
    where: { credentialId },
  });

  // Anti-enumeration: don't reveal whether the credential exists
  if (!storedCredential) {
    return apiError('UNAUTHORIZED', 'Authentication failed', { requestId });
  }

  // Load the user separately
  const user = await db.user.findUnique({
    where: { id: storedCredential.userId },
    select: { id: true, email: true, role: true, organizationId: true, mfaEnabled: true },
  });
  if (!user) {
    return apiError('UNAUTHORIZED', 'Authentication failed', { requestId });
  }

  // Determine expected origin + RP ID
  const expectedOrigin = process.env.WEBAUTHN_ORIGIN ?? `https://${request.headers.get('host')}`;
  const expectedRpId = process.env.WEBAUTHN_RP_ID ?? new URL(expectedOrigin).hostname;

  try {
    const result = await verifyAuthenticationResponse(
      parsed.data.credential,
      parsed.data.challenge,
      expectedOrigin,
      expectedRpId,
      {
        credentialId: storedCredential.credentialId,
        publicKey: storedCredential.publicKey,
        counter: storedCredential.counter,
      },
    );

    if (!result.verified) {
      return apiError('UNAUTHORIZED', 'Signature verification failed', { requestId });
    }

    // Update the credential's counter + lastUsedAt
    await db.passkeyCredential.update({
      where: { id: storedCredential.id },
      data: {
        counter: result.newCounter,
        lastUsedAt: new Date(),
      },
    });

    // Issue JWT tokens
    const family = crypto.randomUUID();
    const scopes = ['*']; // In prod, derive from ROLE_SCOPES
    const accessResult = await issueAccessToken(user, scopes);
    const refreshResult = await issueRefreshToken(user, family, scopes);
    const refreshJtiHash = await hashTokenJti(refreshResult.jti);

    // Store the refresh token
    await db.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refreshJtiHash,
        family,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000),
      },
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
        metadata: JSON.stringify({
          method: 'passkey',
          mfa: false, // passkey IS the MFA (user verification)
          credentialId: credentialId.slice(0, 16) + '...',
        }),
      },
    }).catch(() => {});

    // Set cookies (same as password login)
    const isProd = process.env.NODE_ENV === 'production';
    const cookieOpts = {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict' as const,
      path: '/',
    };

    const response = new Response(JSON.stringify({
      data: {
        verified: true,
        user: { id: user.id, email: user.email, role: user.role, organizationId: user.organizationId },
        expiresIn: ACCESS_TOKEN_TTL_SEC,
      },
      meta: { requestId },
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

    // Set cookies via headers (Response doesn't have .cookies like NextResponse)
    const cookieHeader = [
      `aegis_access_token=${accessResult.token}; HttpOnly; ${isProd ? 'Secure; ' : ''}SameSite=Strict; Path=/; Max-Age=${ACCESS_TOKEN_TTL_SEC}`,
      `aegis_refresh_token=${refreshResult.token}; HttpOnly; ${isProd ? 'Secure; ' : ''}SameSite=Strict; Path=/; Max-Age=${REFRESH_TOKEN_TTL_SEC}`,
    ].join('; ');
    response.headers.append('set-cookie', cookieHeader);

    // CSRF token
    const csrfToken = createHash('sha256').update(crypto.randomUUID() + Date.now()).digest('hex');
    response.headers.append('set-cookie', `csrf-token=${csrfToken}; ${isProd ? 'Secure; ' : ''}SameSite=Strict; Path=/; Max-Age=2592000`);

    return response;
  } catch (e) {
    // Audit log the failure
    await db.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.email,
        action: 'auth.passkey_failed',
        targetType: 'PasskeyCredential',
        targetId: storedCredential.id,
        targetLabel: user.email,
        ip,
        metadata: JSON.stringify({ error: (e as Error).message }),
      },
    }).catch(() => {});

    return apiError('UNAUTHORIZED', `Authentication failed: ${(e as Error).message}`, { requestId });
  }
}
