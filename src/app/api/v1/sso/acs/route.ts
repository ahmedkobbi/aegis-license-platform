import { apiError, apiSuccess, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';

/**
 * POST /api/v1/sso/acs
 * SAML Assertion Consumer Service.
 *
 * Per §8.1: receives the SAML Response from the IdP, extracts the user
 * identity, performs JIT provisioning if needed, maps IdP groups → Aegis
 * roles, and issues a session.
 *
 * SECURITY: This is a simplified implementation for the demo. A production
 * version would validate the SAML response signature, check the response
 * was issued for our SP, prevent replay, and enforce the audience restriction.
 */

const ORG_ID = 'org_aegis_demo';

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const formData = await request.formData().catch(() => null);
  if (!formData) return apiError('VALIDATION_ERROR', 'Expected form-encoded SAMLResponse', { requestId });

  const samlResponse = formData.get('SAMLResponse') as string | null;
  const relayState = formData.get('RelayState') as string | null;
  if (!samlResponse) return apiError('VALIDATION_ERROR', 'Missing SAMLResponse', { requestId });

  // Decode + parse the SAML response (base64-encoded XML).
  let xml: string;
  try {
    xml = Buffer.from(samlResponse, 'base64').toString('utf-8');
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid base64 SAMLResponse', { requestId });
  }

  // Extract NameID (email) + attributes (groups) via regex — production would
  // use a real SAML library with signature verification.
  const nameIdMatch = xml.match(/<saml:NameID[^>]*>([^<]+)<\/saml:NameID>/);
  const email = nameIdMatch?.[1];
  if (!email) return apiError('VALIDATION_ERROR', 'No NameID (email) in SAML response', { requestId });

  const groupMatches = Array.from(xml.matchAll(/<saml:Attribute[^>]*Name="groups"[^>]*>[\s\S]*?<saml:AttributeValue[^>]*>([^<]+)<\/saml:AttributeValue>/g));
  const idpGroups = groupMatches.map((m) => m[1]);

  // Look up SSO config + group mappings
  const sso = await db.sSOConnection.findFirst({ where: { organizationId: ORG_ID, enabled: true } });
  if (!sso) return apiError('SERVICE_UNAVAILABLE', 'SSO not enabled for this organization', { requestId });

  const groupMappings: { idpGroup: string; aegisRole: string }[] = sso.groupMappings ? JSON.parse(sso.groupMappings) : [];
  const role = idpGroups
    .map((g) => groupMappings.find((m) => m.idpGroup === g)?.aegisRole)
    .find((r) => r) ?? 'READONLY';

  // JIT provisioning: find or create the user.
  let user = await db.user.findUnique({ where: { email } });
  if (!user) {
    if (!sso.jitProvisioning) {
      return apiError('FORBIDDEN', 'JIT provisioning disabled — user must be created first', { requestId });
    }
    user = await db.user.create({
      data: {
        organizationId: ORG_ID,
        email,
        passwordHash: '', // SSO users don't have a password
        role,
        mfaEnabled: false,
      },
    });
  } else if (role !== user.role) {
    // Sync role on each login if it changed in the IdP.
    user = await db.user.update({ where: { id: user.id }, data: { role } });
  }

  // Record the SCIM mapping for sync tracking.
  await db.sCIMUserMapping.upsert({
    where: { organizationId_externalId: { organizationId: ORG_ID, externalId: email } },
    update: { active: true, idpGroups: JSON.stringify(idpGroups), email, displayName: email.split('@')[0] },
    create: { organizationId: ORG_ID, externalId: email, userId: user.id, email, displayName: email.split('@')[0], idpGroups: JSON.stringify(idpGroups) },
  });

  await db.auditLog.create({
    data: {
      organizationId: ORG_ID,
      actorId: user.id,
      actorName: email,
      action: 'sso.login',
      targetType: 'User',
      targetId: user.id,
      targetLabel: email,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      metadata: JSON.stringify({ idpGroups, role, relayState }),
    },
  });

  return apiSuccess({
    user: { id: user.id, email: user.email, role: user.role },
    redirect: relayState ?? '/',
  }, { requestId });
}
