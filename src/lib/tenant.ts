/**
 * Multi-tenancy helper — extracts org context from the authenticated session.
 *
 * Per master spec §7: "Every query is scoped to the user's organization."
 *
 * This module provides:
 *   - getOrgId(request) — extracts orgId from the JWT or API key
 *   - orgScopedWhere(request, extraFilters) — builds a Prisma WHERE clause
 *     with `organizationId` pre-filled
 *   - getOrgIdOrDemo(request) — returns the orgId, or 'org_aegis_demo' as
 *     a fallback for SDK/webhook routes that don't have a user session
 *
 * SECURITY:
 *   - The orgId comes from the JWT (signed, can't be tampered)
 *   - API keys are looked up in the DB → orgId comes from the ApiKey record
 *   - A user can NEVER access another org's data — the WHERE clause enforces it
 *   - SDK endpoints (activate/heartbeat/validate) don't use org scoping —
 *     they look up by license key (which is globally unique)
 */

import { requireAuth, type AuthResult } from './session';

/**
 * Extract the organization ID from the request's auth context.
 * Returns 'org_aegis_demo' as fallback for unauthenticated SDK endpoints.
 *
 * Usage:
 *   const orgId = await getOrgIdOrDemo(request);
 *   const licenses = await db.license.findMany({ where: { ...orgScopedWhere(orgId) } });
 */
export async function getOrgIdOrDemo(request: Request): Promise<string> {
  const auth = await requireAuth(request);
  if (auth.ok && auth.user?.organizationId) {
    return auth.user.organizationId;
  }
  return 'org_aegis_demo';
}

/**
 * Extract the organization ID from the request's auth context.
 * Returns null if not authenticated (for routes that require auth).
 *
 * Usage:
 *   const orgId = await getOrgId(request);
 *   if (!orgId) return apiError('UNAUTHORIZED', ...);
 *   const licenses = await db.license.findMany({ where: { organizationId: orgId } });
 */
export async function getOrgId(request: Request): Promise<string | null> {
  const auth = await requireAuth(request);
  if (auth.ok && auth.user?.organizationId) {
    return auth.user.organizationId;
  }
  return null;
}

/**
 * Extract the organization ID from an already-verified auth result.
 * Use this when the route has already called requireAuth().
 *
 * Usage:
 *   const auth = await requireAuth(request);
 *   if (!auth.ok) return auth.response!;
 *   const orgId = getOrgIdFromAuth(auth);
 */
export function getOrgIdFromAuth(auth: AuthResult): string {
  return auth.user?.organizationId ?? 'org_aegis_demo';
}

/**
 * Build an org-scoped WHERE clause for Prisma queries.
 * Ensures every query is scoped to the authenticated user's org.
 *
 * Usage:
 *   const where = { ...orgScopedWhere(orgId), status: 'ACTIVE' };
 *   const licenses = await db.license.findMany({ where });
 */
export function orgScopedWhere(orgId: string, extra?: Record<string, unknown>): Record<string, unknown> {
  return { organizationId: orgId, ...extra };
}

/**
 * Create audit log data with the org ID pre-filled.
 *
 * Usage:
 *   await db.auditLog.create({ data: createAuditData(orgId, { ... }) });
 */
export function createAuditData(orgId: string, data: {
  actorId?: string | null;
  actorName?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel?: string | null;
  ip?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  return {
    organizationId: orgId,
    actorId: data.actorId ?? null,
    actorName: data.actorName ?? null,
    action: data.action,
    targetType: data.targetType,
    targetId: data.targetId,
    targetLabel: data.targetLabel ?? null,
    ip: data.ip ?? null,
    metadata: data.metadata ? JSON.stringify(data.metadata) : null,
  };
}
