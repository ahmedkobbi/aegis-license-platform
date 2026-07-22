import { createHash } from 'node:crypto';
import { apiKeys } from '@/lib/mock-data';
import { apiError, generateRequestId } from './api-response';
import type { NextRequest } from 'next/server';

/**
 * API-key authentication middleware for Next.js API routes.
 *
 * Per master spec §8.7:
 *   "API-key auth (scoped, rotatable, rate-limited) for server-to-server
 *    calls; user JWTs for portal/desktop end-user calls."
 *
 * Usage in a route:
 *   import { requireApiKey } from '@/lib/api-auth';
 *   export async function GET(request: NextRequest) {
 *     const auth = requireApiKey(request);
 *     if (!auth.ok) return auth.response;
 *     // auth.scopes contains the allowed scopes
 *   }
 *
 * Keys are stored as SHA-256 hashes — the raw key is shown once at
 * creation and never retrievable again.
 */

export interface ApiKeyAuth {
  ok: boolean;
  response?: Response;
  keyId?: string;
  scopes?: string[];
  organizationId?: string;
}

export function requireApiKey(request: NextRequest | Request): ApiKeyAuth {
  const requestId = generateRequestId();
  const apiKey = request.headers.get('x-api-key');

  if (!apiKey) {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'UNAUTHORIZED', message: 'X-API-Key header is required', requestId } },
        { status: 401 },
      ),
    };
  }

  // Hash the key for lookup (same as the NestJS ApiKeyStrategy).
  const keyHash = createHash('sha256').update(apiKey).digest('hex');

  // Look up the key — in production this hits Prisma.
  // For demo: check against the mock apiKeys array (comparing prefix).
  const keyPrefix = apiKey.slice(0, 16);
  const record = apiKeys.find((k) => k.prefix === keyPrefix && !k.revoked);

  if (!record) {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'UNAUTHORIZED', message: 'Invalid or revoked API key', requestId } },
        { status: 401 },
      ),
    };
  }

  return {
    ok: true,
    keyId: record.id,
    scopes: record.scopes,
    organizationId: 'org_aegis_demo',
  };
}

/**
 * Check if the API key has a specific scope.
 */
export function hasScope(auth: ApiKeyAuth, scope: string): boolean {
  if (!auth.ok || !auth.scopes) return false;
  return auth.scopes.includes(scope) || auth.scopes.includes('*');
}

/**
 * Require a specific scope — returns a 403 response if missing.
 */
export function requireScope(auth: ApiKeyAuth, scope: string): ApiKeyAuth {
  if (!auth.ok) return auth;
  if (!hasScope(auth, scope)) {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'FORBIDDEN', message: `API key lacks required scope: ${scope}`, requestId: generateRequestId() } },
        { status: 403 },
      ),
    };
  }
  return auth;
}
