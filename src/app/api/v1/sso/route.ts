import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { validateFetchUrl } from '@/lib/security';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET /api/v1/sso — get the org's SSO connection
 * POST /api/v1/sso — create or update the SSO connection
 * PATCH /api/v1/sso — toggle enable/disable, update fields
 *
 * Per master spec §8.1: "SAML SSO + SCIM provisioning (enterprise tier)."
 *
 * SECURITY: The SCIM bearer token is hashed (SHA-256) on the server and never
 * returned in plaintext after creation. The IdP metadata XML is fetched +
 * cached server-side (never executed client-side).
 */

const ORG_ID = 'org_aegis_demo';

const UpsertSchema = z.object({
  enabled: z.boolean().optional(),
  idpType: z.enum(['okta', 'azure-ad', 'google', 'onelogin', 'custom']).optional(),
  idpMetadataUrl: z.string().url().optional().nullable(),
  idpMetadataXml: z.string().optional().nullable(),
  idpEntityId: z.string().optional().nullable(),
  spEntityId: z.string().optional(),
  acsUrl: z.string().optional(),
  certificateFingerprint: z.string().optional().nullable(),
  scimEnabled: z.boolean().optional(),
  scimEndpoint: z.string().optional().nullable(),
  jitProvisioning: z.boolean().optional(),
  groupMappings: z.array(z.object({ idpGroup: z.string(), aegisRole: z.string() })).optional(),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'sso:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:sso-config:${ip}`, { limit: 20, windowMs: 60000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });


  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = UpsertSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Fetch + cache IdP metadata if a URL was provided.
  // SECURITY: validate the URL to prevent SSRF (blocking private IPs,
  // loopback, cloud metadata endpoints, non-HTTP schemes).
  let metadataXml = parsed.data.idpMetadataXml ?? null;
  if (parsed.data.idpMetadataUrl && !metadataXml) {
    const safeUrl = validateFetchUrl(parsed.data.idpMetadataUrl);
    if (!safeUrl) {
      return apiError('VALIDATION_ERROR', 'IdP metadata URL must be a public HTTP(S) endpoint (private IPs blocked)', { requestId });
    }
    try {
      const res = await fetch(safeUrl.toString(), {
        signal: AbortSignal.timeout(10_000),
        redirect: 'error', // don't follow redirects (SSRF via redirect)
        headers: { 'accept': 'application/xml,text/xml' },
      });
      if (res.ok) metadataXml = await res.text();
    } catch (e) {
      return apiError('VALIDATION_ERROR', `Failed to fetch IdP metadata: ${(e as Error).message}`, { requestId });
    }
  }

  // Generate a new SCIM bearer token if SCIM is being enabled for the first time.
  const existing = await db.sSOConnection.findFirst({ where: { organizationId: ORG_ID } });
  let scimTokenHash = existing?.scimBearerTokenHash ?? null;
  let scimTokenPrefix = existing?.scimBearerTokenPrefix ?? null;
  let newScimToken: string | null = null;
  if (parsed.data.scimEnabled && !scimTokenHash) {
    newScimToken = `scim_${crypto.randomUUID().replace(/-/g, '')}`;
    const { createHash } = await import('node:crypto');
    scimTokenHash = createHash('sha256').update(newScimToken).digest('hex');
    scimTokenPrefix = newScimToken.slice(0, 12);
  }

  const data = {
    enabled: parsed.data.enabled,
    idpType: parsed.data.idpType,
    idpMetadataUrl: parsed.data.idpMetadataUrl,
    idpMetadataXml: metadataXml,
    idpEntityId: parsed.data.idpEntityId,
    spEntityId: parsed.data.spEntityId,
    acsUrl: parsed.data.acsUrl,
    certificateFingerprint: parsed.data.certificateFingerprint,
    scimEnabled: parsed.data.scimEnabled,
    scimEndpoint: parsed.data.scimEndpoint,
    scimBearerTokenHash: scimTokenHash,
    scimBearerTokenPrefix: scimTokenPrefix,
    jitProvisioning: parsed.data.jitProvisioning,
    groupMappings: parsed.data.groupMappings ? JSON.stringify(parsed.data.groupMappings) : undefined,
  };

  // Remove undefined fields so Prisma doesn't null them out.
  const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));

  const sso = await db.sSOConnection.upsert({
    where: { id: existing?.id ?? 'sso_demo_001' },
    update: cleanData,
    create: {
      id: 'sso_demo_001',
      organizationId: ORG_ID,
      spEntityId: parsed.data.spEntityId ?? 'https://api.aegis-demo.io/saml/sp',
      acsUrl: parsed.data.acsUrl ?? 'https://api.aegis-demo.io/saml/acs',
      ...cleanData,
    } as any,
  });

  // Audit log
  await db.auditLog.create({
    data: {
      organizationId: ORG_ID,
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'sso.configure',
      targetType: 'SSOConnection',
      targetId: sso.id,
      targetLabel: `${sso.idpType} SSO ${sso.enabled ? 'enabled' : 'disabled'}`,
      ip: null,
      metadata: JSON.stringify({ enabled: sso.enabled, scimEnabled: sso.scimEnabled }),
    },
  });

  // Return the new SCIM token ONCE if generated.
  const { scimBearerTokenHash: _, scimBearerTokenPrefix: __, ...safe } = sso;
  return apiSuccess({
    sso: {
      ...safe,
      groupMappings: safe.groupMappings ? JSON.parse(safe.groupMappings) : [],
      scimTokenConfigured: !!scimTokenHash,
      scimTokenPrefix: scimTokenPrefix,
      ...(newScimToken ? { scimToken: newScimToken, warning: 'Store this SCIM token securely — it will not be shown again.' } : {}),
    },
  }, { requestId }, 201);
}
