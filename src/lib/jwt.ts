/**
 * JWT signing + verification using Web Crypto API (SubtleCrypto).
 *
 * Per master spec §8.1: "Short-lived access tokens (≈15 min) + rotating
 * refresh tokens with reuse detection."
 *
 * Algorithm: HS256 (HMAC-SHA-256) — symmetric, fast, suitable for single-API
 * deployments. For multi-service deployments, switch to RS256/EdDSA with
 * public/private key pair.
 *
 * SECURITY:
 *   - Secrets are read from env (JWT_ACCESS_SECRET, JWT_REFRESH_SECRET) —
 *     different secrets for access vs refresh so a leaked access secret
 *     can't mint refresh tokens.
 *   - Secrets must be ≥ 32 bytes (256 bits) — enforced at boot.
 *   - Tokens include `iat`, `exp`, `jti` (JWT ID for revocation), `sub`
 *     (user ID), `org`, `role`, `scopes`.
 *   - Constant-time signature comparison via Web Crypto.
 */

const ACCESS_TOKEN_TTL_SEC = 15 * 60; // 15 min
const REFRESH_TOKEN_TTL_SEC = 30 * 86_400; // 30 days

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

interface JwtPayload {
  sub: string; // user ID
  org: string; // organization ID
  role: string; // OWNER | ADMIN | BILLING | SUPPORT | READONLY | DEVELOPER
  scopes: string[];
  type: 'access' | 'refresh';
  family?: string; // refresh token family (for reuse detection)
  jti: string; // JWT ID (for revocation)
  iat: number; // issued at (unix seconds)
  exp: number; // expires at (unix seconds)
}

function getSecret(type: 'access' | 'refresh'): Uint8Array {
  const envVar = type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET';
  const secret = process.env[envVar];
  if (!secret) {
    // Dev fallback — generate a stable per-process secret.
    // In production, missing secret = boot failure (enforced in env.ts).
    if (process.env.NODE_ENV === 'production') {
      throw new Error(`${envVar} must be set in production`);
    }
    return TEXT_ENCODER.encode('dev-fallback-secret-do-not-use-in-production-32b');
  }
  if (secret.length < 32) {
    throw new Error(`${envVar} must be at least 32 bytes (got ${secret.length})`);
  }
  return TEXT_ENCODER.encode(secret);
}

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' } as any,
    false,
    ['sign', 'verify'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, data as BufferSource);
  return new Uint8Array(sig);
}

function base64UrlEncode(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  return buf.toString('base64url');
}

function base64UrlDecode(str: string): Uint8Array {
  return new Uint8Array(Buffer.from(str, 'base64url'));
}

/**
 * Sign a JWT (HS256).
 */
export async function signJwt(
  payload: Omit<JwtPayload, 'iat' | 'exp' | 'jti'>,
  ttlSec: number = ACCESS_TOKEN_TTL_SEC,
): Promise<{ token: string; jti: string; exp: number }> {
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const fullPayload: JwtPayload = {
    ...payload,
    jti,
    iat: now,
    exp: now + ttlSec,
  };

  const header = { alg: 'HS256', typ: 'JWT' };
  const headerB64 = base64UrlEncode(TEXT_ENCODER.encode(JSON.stringify(header)));
  const payloadB64 = base64UrlEncode(TEXT_ENCODER.encode(JSON.stringify(fullPayload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const signature = await hmacSha256(getSecret(payload.type), TEXT_ENCODER.encode(signingInput) as BufferSource);
  const sigB64 = base64UrlEncode(signature);

  return { token: `${signingInput}.${sigB64}`, jti, exp: fullPayload.exp };
}

/**
 * Verify a JWT (HS256). Returns the payload or null.
 * Performs: signature check, expiry check, type check.
 */
export async function verifyJwt(token: string, expectedType: 'access' | 'refresh'): Promise<JwtPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;

  // Decode header to verify algorithm
  let header: { alg?: string; typ?: string };
  try {
    header = JSON.parse(TEXT_DECODER.decode(base64UrlDecode(headerB64!)));
  } catch {
    return null;
  }
  if (header.alg !== 'HS256') return null; // reject algorithm confusion attacks

  // Decode payload (before signature verification — but don't trust it yet)
  let payload: JwtPayload;
  try {
    payload = JSON.parse(TEXT_DECODER.decode(base64UrlDecode(payloadB64!)));
  } catch {
    return null;
  }

  // Verify signature using constant-time comparison
  const expectedSig = await hmacSha256(getSecret(payload.type), TEXT_ENCODER.encode(signingInput) as BufferSource);
  const providedSig = base64UrlDecode(sigB64!);

  if (expectedSig.length !== providedSig.length) return null;
  // crypto.subtle.verify is constant-time
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    getSecret(payload.type) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' } as any,
    false,
    ['verify'],
  );
  const valid = await crypto.subtle.verify('HMAC', cryptoKey, providedSig as BufferSource, TEXT_ENCODER.encode(signingInput) as BufferSource);
  if (!valid) return null;

  // Check type
  if (payload.type !== expectedType) return null;

  // Check expiry
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) return null;

  return payload;
}

/**
 * Issue an access token (15 min TTL).
 */
export async function issueAccessToken(user: { id: string; organizationId: string; role: string }, scopes: string[] = ['*']) {
  return signJwt(
    { sub: user.id, org: user.organizationId, role: user.role, scopes, type: 'access' },
    ACCESS_TOKEN_TTL_SEC,
  );
}

/**
 * Issue a refresh token (30 day TTL) with a family ID for reuse detection.
 */
export async function issueRefreshToken(user: { id: string; organizationId: string; role: string }, family: string, scopes: string[] = ['*']) {
  return signJwt(
    { sub: user.id, org: user.organizationId, role: user.role, scopes, type: 'refresh', family },
    REFRESH_TOKEN_TTL_SEC,
  );
}

/**
 * Hash a refresh token's JTI for storage (so the raw token isn't in the DB).
 */
export async function hashTokenJti(jti: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', TEXT_ENCODER.encode(jti));
  return Buffer.from(hash).toString('hex');
}

export { ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_SEC };
export type { JwtPayload };
