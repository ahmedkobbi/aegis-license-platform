import { createHash } from 'node:crypto';
import { db } from '@/lib/db';
import { apiError, generateRequestId } from './api-response';
import type { NextRequest } from 'next/server';

/**
 * API-key authentication middleware for Next.js API routes.
 *
 * Per master spec §8.7:
 *   "API-key auth (scoped, rotatable, rate-limited) for server-to-server
 *    calls; user JWTs for portal/desktop end-user calls."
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

export async function requireApiKey(request: NextRequest | Request): Promise<ApiKeyAuth> {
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

  // Hash the key for constant-time DB lookup.
  const keyHash = createHash('sha256').update(apiKey).digest('hex');

  const record = await db.apiKey.findUnique({
    where: { keyHash },
    select: { id: true, scopes: true, organizationId: true, revoked: true },
  });

  if (!record || record.revoked) {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'UNAUTHORIZED', message: 'Invalid or revoked API key', requestId } },
        { status: 401 },
      ),
    };
  }

  // Update lastUsedAt (fire-and-forget — don't block the response on it).
  db.apiKey.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  return {
    ok: true,
    keyId: record.id,
    scopes: record.scopes.split(',').filter(Boolean),
    organizationId: record.organizationId,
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
