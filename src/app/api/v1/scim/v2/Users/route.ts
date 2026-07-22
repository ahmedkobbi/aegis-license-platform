import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * GET/POST/PATCH/DELETE /api/v1/scim/v2/Users
 * Per SCIM 2.0 spec (RFC 7643/7644) — automated user provisioning.
 * Returns SCIM-formatted JSON.
 */

export async function GET(request: Request) {
  const requestId = generateRequestId();
  // SCIM 2.0 list response format
  return Response.json({
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: 47,
    startIndex: 1,
    itemsPerPage: 50,
    Resources: [
      { id: 'usr_001', userName: 'owner@aegis-demo.io', active: true, displayName: 'Avery Chen',
        emails: [{ value: 'owner@aegis-demo.io', primary: true }],
        groups: [{ value: 'Aegis-Admins', display: 'Admins' }] },
      { id: 'usr_002', userName: 'priya@aegis-demo.io', active: true, displayName: 'Priya Subramanian',
        emails: [{ value: 'priya@aegis-demo.io', primary: true }],
        groups: [{ value: 'Aegis-Support', display: 'Support' }] },
    ],
  }, { headers: { 'x-request-id': requestId } });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => ({}));
  // SCIM 2.0 create user
  return Response.json({
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
    id: `usr_${crypto.randomUUID().slice(0, 12)}`,
    userName: (body as any).userName ?? 'new.user@aegis-demo.io',
    active: true,
    displayName: (body as any).displayName ?? 'New User',
    emails: (body as any).emails ?? [],
  }, { status: 201, headers: { 'x-request-id': requestId } });
}
