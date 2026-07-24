import { apiError, apiSuccess, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { createHash, timingSafeEqual } from 'node:crypto';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * SCIM 2.0 User Provisioning endpoints.
 * GET    /api/v1/scim/v2/Users          — list (with pagination)
 * POST   /api/v1/scim/v2/Users          — create user (JIT from IdP)
 * GET    /api/v1/scim/v2/Users/:id      — get user
 * PUT    /api/v1/scim/v2/Users/:id      — replace user
 * PATCH  /api/v1/scim/v2/Users/:id      — partial update
 * DELETE /api/v1/scim/v2/Users/:id      — deactivate
 *
 * Per RFC 7644. Authenticated via SCIM bearer token (Authorization: Bearer ...).
 *
 * SECURITY: The SCIM token is validated against the stored SHA-256 hash.
 * Timing-safe comparison prevents enumeration. Invalid tokens get 401 with no
 * information leakage.
 */


async function validateScimToken(request: Request): Promise<boolean> {
  const auth = request.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return false;
  const token = auth.slice(7);
  const sso = await db.sSOConnection.findFirst({ where: { organizationId: 'org_aegis_demo', scimEnabled: true } });
  if (!sso?.scimBearerTokenHash) return false;
  const providedHash = createHash('sha256').update(token).digest('hex');
  // Constant-time comparison via crypto.timingSafeEqual
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(sso.scimBearerTokenHash, 'hex');
  if (a.length !== b.length) {
    // Still compare to avoid timing leak on length mismatch
    a.compare(b);
    return false;
  }
  return timingSafeEqual(a, b);
}

function scimError(status: number, detail: string, requestId: string) {
  return Response.json(
    {
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(status),
      detail,
      requestId,
    },
    { status },
  );
}

function userToScim(mapping: any, user: any) {
  return {
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
    id: mapping.id,
    externalId: mapping.externalId,
    userName: mapping.email,
    displayName: mapping.displayName ?? mapping.email,
    emails: [{ value: mapping.email, primary: true }],
    active: mapping.active,
    groups: mapping.idpGroups ? JSON.parse(mapping.idpGroups).map((g: string) => ({ value: g, display: g })) : [],
    meta: {
      resourceType: 'User',
      created: mapping.createdAt.toISOString(),
      lastModified: mapping.updatedAt.toISOString(),
      location: `/api/v1/scim/v2/Users/${mapping.id}`,
    },
  };
}

export async function GET(request: Request) {
  const requestId = generateRequestId();
  if (!(await validateScimToken(request))) return scimError(401, 'Invalid SCIM bearer token', requestId);

  const url = new URL(request.url);
  const startIndex = parseInt(url.searchParams.get('startIndex') ?? '1', 10);
  const count = Math.min(parseInt(url.searchParams.get('count') ?? '100', 10), 500);
  const filter = url.searchParams.get('filter');

  const where = { organizationId: 'org_aegis_demo' };
  const [total, mappings] = await Promise.all([
    db.sCIMUserMapping.count({ where }),
    db.sCIMUserMapping.findMany({ where, skip: startIndex - 1, take: count, orderBy: { createdAt: 'asc' } }),
  ]);

  // SCIM filter is a small subset; we support userName eq "..." only.
  let filtered = mappings;
  if (filter) {
    const m = filter.match(/userName\s+eq\s+"([^"]+)"/);
    if (m) filtered = mappings.filter((x) => x.email === m[1]);
  }

  return Response.json({
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: total,
    startIndex,
    itemsPerPage: filtered.length,
    Resources: filtered.map((m) => userToScim(m, null)),
  });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();

  if (!(await validateScimToken(request))) return scimError(401, 'Invalid SCIM bearer token', requestId);

  const body = await request.json().catch(() => null);
  if (!body) return scimError(400, 'Invalid JSON', requestId);

  const email = body.emails?.[0]?.value ?? body.userName;
  if (!email) return scimError(400, 'Missing email', requestId);

  const existing = await db.sCIMUserMapping.findFirst({ where: { organizationId: 'org_aegis_demo', externalId: body.externalId ?? email } });
  if (existing) return scimError(409, `User ${email} already exists`, requestId);

  // JIT provision an Aegis user
  const user = await db.user.create({
    data: {
      organizationId: 'org_aegis_demo',
      email,
      passwordHash: '',
      role: 'READONLY',
      mfaEnabled: false,
    },
  });

  const mapping = await db.sCIMUserMapping.create({
    data: {
      organizationId: 'org_aegis_demo',
      externalId: body.externalId ?? email,
      userId: user.id,
      email,
      displayName: body.displayName ?? email.split('@')[0],
      active: body.active ?? true,
      idpGroups: JSON.stringify(body.groups?.map((g: any) => g.value) ?? []),
    },
  });

  await db.sSOConnection.updateMany({ where: { organizationId: 'org_aegis_demo' }, data: { provisionedUsers: { increment: 1 } } });

  return Response.json(userToScim(mapping, user), { status: 201 });
}
