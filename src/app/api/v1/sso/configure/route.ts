import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';
import { ssoConfigs } from '@/lib/enterprise-features';

/** GET /api/v1/sso — get SSO config. POST — configure SSO. */
export async function GET() {
  return apiSuccess({ config: ssoConfigs[0] }, { requestId: generateRequestId() });
}

const Schema = z.object({
  enabled: z.boolean(),
  idpType: z.enum(['okta', 'azure-ad', 'google', 'onelogin', 'custom']),
  idpMetadataUrl: z.string().url(),
  scimEnabled: z.boolean(),
  jitProvisioning: z.boolean(),
  groupMappings: z.array(z.object({ idpGroup: z.string(), aegisRole: z.string() })),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  Object.assign(ssoConfigs[0]!, parsed.data);
  return apiSuccess({ config: ssoConfigs[0] }, { requestId });
}
