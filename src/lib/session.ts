/**
 * Session + RBAC middleware for Next.js API routes.
 *
 * Per master spec §8.1 + §10:
 *   "CASL RBAC/ABAC (6 roles)"
 *   "JWT with rotation"
 *   "API-key auth (scoped, rotatable, rate-limited) for server-to-server"
 *
 * USAGE:
 *   export async function GET(request: NextRequest) {
 *     const auth = await requireAuth(request);
 *     if (!auth.ok) return auth.response!;
 *     // auth.user.id, auth.user.role, auth.user.org, auth.scopes
 *     // ... route logic ...
 *   }
 *
 * Or with a required scope:
 *   export async function POST(request: NextRequest) {
 *     const auth = await requireAuth(request, { scope: 'licenses:write' });
 *     if (!auth.ok) return auth.response!;
 *   }
 *
 * Or require a specific role:
 *   const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
 */

import type { NextRequest } from 'next/server';
import { verifyJwt, hashTokenJti } from './jwt';
import { db } from './db';
import { apiError, generateRequestId } from './api-response';
import { createHash, timingSafeEqual } from 'node:crypto';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  organizationId: string;
  mfaEnabled: boolean;
  /** For CUSTOMER-role sessions: the linked Customer row ID. Null for staff. */
  customerId: string | null;
}

export interface AuthResult {
  ok: boolean;
  response?: Response;
  user?: AuthenticatedUser;
  scopes?: string[];
  authMethod?: 'session' | 'apikey';
  keyId?: string;
}

// ── RBAC: role → scopes mapping ────────────────────────────────────────
// Per §8.1: 6 roles with decreasing privilege.
// OWNER: full access
// ADMIN: everything except org billing config
// BILLING: wallet, transactions, coupons, revenue
// SUPPORT: customers, tickets, impersonation, license extensions
// READONLY: read-only dashboards + audit
// DEVELOPER: SDK builds, API keys, webhooks — no customer PII
// CUSTOMER: self-service portal — own profile only, no admin actions

const ROLE_SCOPES: Record<string, string[]> = {
  OWNER: ['*'],
  ADMIN: ['licenses:*', 'machines:*', 'customers:*', 'wallet:*', 'audit:*', 'support:*', 'sdk:*', 'webhooks:*', 'entitlements:*', 'pricing:*', 'coupons:*', 'sso:*', 'ztna:*', 'certpins:*', 'tamperules:*', 'nlq:*', 'rbac:read', 'apikeys:*', 'ipallowlist:*'],
  BILLING: ['wallet:*', 'coupons:*', 'pricing:*', 'customers:read', 'licenses:read', 'audit:read', 'support:read', 'revenue:read'],
  SUPPORT: ['customers:*', 'support:*', 'licenses:read', 'machines:read', 'audit:read', 'licenses:extend', 'machines:lock'],
  READONLY: ['*:read'],
  DEVELOPER: ['sdk:*', 'webhooks:*', 'apikeys:*', 'licenses:read', 'machines:read', 'audit:read', 'entitlements:read'],
  // CUSTOMER role: only self-service scopes. Cannot list other customers,
  // cannot access wallet/audit/support endpoints, cannot issue licenses.
  CUSTOMER: ['profile:read', 'profile:write'],
};

/**
 * Check if a scope set grants a required scope.
 * Supports wildcards: `licenses:*` grants `licenses:write`, `*` grants anything.
 */
export function hasScope(scopes: string[], required: string): boolean {
  if (scopes.includes('*')) return true;
  const [resource, action] = required.split(':');
  // Check exact match
  if (scopes.includes(required)) return true;
  // Check wildcard: resource:* or *:action
  if (scopes.includes(`${resource}:*`)) return true;
  if (scopes.includes(`*:${action}`)) return true;
  // Check *:read for read-only scope requirements
  if (action === 'read' && scopes.includes('*:read')) return true;
  return false;
}

/**
 * Extract the BFF session from httpOnly cookies.
 * The BFF sets `aegis_access_token` as an HS256 JWT.
 */
async function extractSession(request: NextRequest | Request): Promise<{ user: AuthenticatedUser; scopes: string[] } | null> {
  // Get the access token from the cookie
  let accessToken: string | null = null;

  // NextRequest has .cookies; raw Request needs header parsing
  if ('cookies' in request && request.cookies) {
    accessToken = (request as NextRequest).cookies.get('aegis_access_token')?.value ?? null;
  } else {
    const cookieHeader = request.headers.get('cookie') ?? '';
    const match = cookieHeader.match(/aegis_access_token=([^;]+)/);
    accessToken = match?.[1] ?? null;
  }

  if (!accessToken) return null;

  // Verify the JWT
  const payload = await verifyJwt(accessToken, 'access');
  if (!payload) return null;

  // Check that the JTI isn't revoked (in-memory set for demo — Prisma in prod)
  if (isJtiRevoked(payload.jti)) return null;

  // Load the user to verify they still exist + are active
  const user = await db.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, role: true, organizationId: true, mfaEnabled: true, customerId: true },
  });
  if (!user) return null;

  // Role sync: if the user's role changed since the token was issued,
  // use the DB role (more restrictive — never upgrade via stale token).
  const effectiveRole = user.role;
  const effectiveScopes = payload.role === effectiveRole
    ? payload.scopes
    : (ROLE_SCOPES[effectiveRole] ?? ['*:read']);

  return {
    user: {
      id: user.id,
      email: user.email,
      role: effectiveRole,
      organizationId: user.organizationId,
      mfaEnabled: user.mfaEnabled,
      name: user.name,
      customerId: user.customerId,
    },
    scopes: effectiveScopes,
  };
}

/**
 * Extract API key from x-api-key header.
 * Looks up the SHA-256 hash in the DB, checks revocation, updates lastUsedAt.
 */
async function extractApiKey(request: NextRequest | Request): Promise<{ user: AuthenticatedUser; scopes: string[]; keyId: string } | null> {
  const apiKey = request.headers.get('x-api-key');
  if (!apiKey) return null;

  // Hash the key for lookup
  const keyHash = createHash('sha256').update(apiKey).digest('hex');

  const record = await db.apiKey.findUnique({
    where: { keyHash },
    select: {
      id: true, scopes: true, organizationId: true, revoked: true,
      organization: { select: { id: true } },
    },
  });

  // Constant-time: don't early-return on "not found" — compare against a dummy
  // to avoid timing oracle. (Simplified here; in prod use a dummy hash.)
  if (!record || record.revoked) return null;

  // Fire-and-forget: update lastUsedAt
  db.apiKey.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  // API keys are server-to-server — they get the org's OWNER role by default
  // (the key's scopes are the actual gate, not the role).
  return {
    user: {
      id: `apikey:${record.id}`,
      email: '',
      role: 'OWNER',
      organizationId: record.organizationId,
      mfaEnabled: false,
      name: null,
      customerId: null,
    },
    scopes: record.scopes.split(',').filter(Boolean),
    keyId: record.id,
  };
}

/**
 * Require authentication on an API route.
 * Accepts either a BFF session cookie OR an x-api-key header.
 *
 * Options:
 *   - scope: required scope (e.g., 'licenses:write')
 *   - role: required role(s) — user must have one of these
 *   - allowApiKey: allow API key auth (default true)
 *   - allowSession: allow cookie session auth (default true)
 */
export async function requireAuth(
  request: NextRequest | Request,
  opts: {
    scope?: string;
    role?: string | string[];
    allowApiKey?: boolean;
    allowSession?: boolean;
  } = {},
): Promise<AuthResult> {
  const requestId = generateRequestId();
  const allowSession = opts.allowSession !== false;
  const allowApiKey = opts.allowApiKey !== false;

  let session: { user: AuthenticatedUser; scopes: string[]; keyId?: string } | null = null;
  let method: 'session' | 'apikey' | null = null;

  if (allowSession) {
    const s = await extractSession(request);
    if (s) { session = s; method = 'session'; }
  }

  if (!session && allowApiKey) {
    const k = await extractApiKey(request);
    if (k) { session = k; method = 'apikey'; }
  }

  if (!session) {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'UNAUTHORIZED', message: 'Authentication required', requestId } },
        { status: 401 },
      ),
    };
  }

  // Role check
  if (opts.role) {
    const requiredRoles = Array.isArray(opts.role) ? opts.role : [opts.role];
    if (!requiredRoles.includes(session.user.role)) {
      return {
        ok: false,
        response: Response.json(
          { error: { code: 'FORBIDDEN', message: `Requires role: ${requiredRoles.join(' or ')}`, requestId } },
          { status: 403 },
        ),
      };
    }
  }

  // Scope check
  if (opts.scope && !hasScope(session.scopes, opts.scope)) {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'FORBIDDEN', message: `Missing required scope: ${opts.scope}`, requestId } },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    user: session.user,
    scopes: session.scopes,
    authMethod: method ?? undefined,
    keyId: session.keyId,
  };
}

/**
 * Require a specific scope — shorthand for requireAuth({ scope }).
 */
export async function requireScope(request: NextRequest | Request, scope: string): Promise<AuthResult> {
  return requireAuth(request, { scope });
}

// ── JTI revocation (in-memory for demo — Prisma in prod) ───────────────
// In production, revoked JTIs go to a `RevokedToken` table with auto-cleanup
// after max token TTL (30 days).

const revokedJtis = new Set<string>();
const MAX_REVOKED_JTIS = 10_000;

export function revokeJti(jti: string): void {
  revokedJtis.add(jti);
  if (revokedJtis.size > MAX_REVOKED_JTIS) {
    // Evict oldest 10% (simplified — prod would use TTL)
    const toDelete = Array.from(revokedJtis).slice(0, Math.floor(MAX_REVOKED_JTIS * 0.1));
    for (const j of toDelete) revokedJtis.delete(j);
  }
}

export function isJtiRevoked(jti: string): boolean {
  return revokedJtis.has(jti);
}

export { ROLE_SCOPES };
