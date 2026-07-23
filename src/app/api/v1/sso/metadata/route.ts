import { db } from '@/lib/db';

/**
 * GET /api/v1/sso/metadata
 * SAML Service Provider metadata XML.
 * Per §8.1: IdP consumes this to configure the SP.
 */
export async function GET() {
  const ORG_ID = 'org_aegis_demo';
  const sso = await db.sSOConnection.findFirst({ where: { organizationId: ORG_ID } });

  const spEntityId = sso?.spEntityId ?? 'https://api.aegis-demo.io/saml/sp';
  const acsUrl = sso?.acsUrl ?? 'https://api.aegis-demo.io/saml/acs';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${spEntityId}">
  <SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</NameIDFormat>
    <AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${acsUrl}" index="0" isDefault="true"/>
    <SingleLogoutService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${spEntityId}/slo"/>
  </SPSSODescriptor>
</EntityDescriptor>`;

  return new Response(xml, {
    headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' },
  });
}
