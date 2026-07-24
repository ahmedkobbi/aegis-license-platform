import { db } from '@/lib/db';
import { createHash, timingSafeEqual } from 'node:crypto';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * SCIM 2.0 User Provisioning — single-user operations.
 * GET    /api/v1/scim/v2/Users/:id      — get user
 * PUT    /api/v1/scim/v2/Users/:id      — replace user
 * PATCH  /api/v1/scim/v2/Users/:id      — partial update
 * DELETE /api/v1/scim/v2/Users/:id      — deactivate
 *
 * Per RFC 7644. Authenticated via SCIM bearer token.
 */


async function validateScimToken(request: Request): Promise<boolean> {
  const auth = request.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return false;
  const token = auth.slice(7);
  const sso = await db.sSOConnection.findFirst({ where: { organizationId: 'org_aegis_demo', scimEnabled: true } });
  if (!sso?.scimBearerTokenHash) return false;
  const providedHash = createHash('sha256').update(token).digest('hex');
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(sso.scimBearerTokenHash, 'hex');
  if (a.length !== b.length) {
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

function userToScim(mapping: any) {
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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = crypto.randomUUID();
  if (!(await validateScimToken(request))) return scimError(401, 'Invalid SCIM bearer token', requestId);

  const { id } = await params;
  const mapping = await db.sCIMUserMapping.findUnique({ where: { id } });
  if (!mapping || mapping.organizationId !== 'org_aegis_demo') return scimError(404, 'User not found', requestId);

  return Response.json(userToScim(mapping));
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = crypto.randomUUID();
  if (!(await validateScimToken(request))) return scimError(401, 'Invalid SCIM bearer token', requestId);

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body) return scimError(400, 'Invalid JSON', requestId);

  const mapping = await db.sCIMUserMapping.findUnique({ where: { id } });
  if (!mapping || mapping.organizationId !== 'org_aegis_demo') return scimError(404, 'User not found', requestId);

  const updated = await db.sCIMUserMapping.update({
    where: { id },
    data: {
      email: body.emails?.[0]?.value ?? mapping.email,
      displayName: body.displayName ?? mapping.displayName,
      active: body.active ?? mapping.active,
      idpGroups: JSON.stringify(body.groups?.map((g: any) => g.value) ?? JSON.parse(mapping.idpGroups)),
    },
  });

  return Response.json(userToScim(updated));
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = crypto.randomUUID();
  if (!(await validateScimToken(request))) return scimError(401, 'Invalid SCIM bearer token', requestId);

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body) return scimError(400, 'Invalid JSON', requestId);

  const mapping = await db.sCIMUserMapping.findUnique({ where: { id } });
  if (!mapping || mapping.organizationId !== 'org_aegis_demo') return scimError(404, 'User not found', requestId);

  const data: any = {};
  for (const op of body.Operations ?? []) {
    if (op.op === 'replace') {
      if (op.path === 'active') data.active = op.value;
      else if (op.path === 'displayName') data.displayName = op.value;
      else if (op.path === 'userName') data.email = op.value;
      else Object.assign(data, op.value);
    }
  }

  const updated = await db.sCIMUserMapping.update({ where: { id }, data });
  return Response.json(userToScim(updated));
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = crypto.randomUUID();
  if (!(await validateScimToken(request))) return scimError(401, 'Invalid SCIM bearer token', requestId);

  const { id } = await params;
  const mapping = await db.sCIMUserMapping.findUnique({ where: { id } });
  if (!mapping || mapping.organizationId !== 'org_aegis_demo') return scimError(404, 'User not found', requestId);

  await db.sCIMUserMapping.update({ where: { id }, data: { active: false } });
  if (mapping.userId) {
    await db.user.update({ where: { id: mapping.userId }, data: { role: 'READONLY' } });
  }
  return new Response(null, { status: 204 });
}
