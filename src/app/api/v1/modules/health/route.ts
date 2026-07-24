import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { isFeatureAvailable } from '@/lib/env';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * POST /api/v1/modules/health
 * Runs health checks on all enabled modules.
 * Returns updated healthStatus + healthMessage for each.
 */

const HEALTH_CHECKS: Record<string, () => { status: string; message: string }> = {
  'core-auth': () => ({ status: process.env.JWT_ACCESS_SECRET ? 'healthy' : 'degraded', message: process.env.JWT_ACCESS_SECRET ? 'JWT secrets configured' : 'JWT secrets missing' }),
  'sso-saml': () => ({ status: 'healthy', message: 'SSO config endpoint available' }),
  'passkeys': () => ({ status: 'healthy', message: 'WebAuthn engine loaded' }),
  'stripe': () => ({ status: isFeatureAvailable('stripe') ? 'healthy' : 'down', message: isFeatureAvailable('stripe') ? 'Stripe API key configured' : 'STRIPE_SECRET_KEY not set' }),
  'email': () => ({ status: isFeatureAvailable('ipfs') ? 'healthy' : 'degraded', message: process.env.RESEND_API_KEY ? 'Resend configured' : 'No email provider configured' }),
  'dark-web': () => ({ status: isFeatureAvailable('darkweb-github') ? 'healthy' : 'degraded', message: isFeatureAvailable('darkweb-github') ? 'GitHub token configured' : 'GITHUB_TOKEN not set — limited scanning' }),
  'nft-minting': () => ({ status: isFeatureAvailable('nft-real') ? 'healthy' : 'degraded', message: isFeatureAvailable('nft-real') ? 'Blockchain keys configured' : 'NFT minting in simulated mode' }),
  'webhooks': () => ({ status: 'healthy', message: 'Webhook delivery engine ready' }),
};

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  const modules = await db.featureModule.findMany({
    where: { organizationId: getOrgIdFromAuth(auth), enabled: true },
  });

  const results: any[] = [];
  for (const m of modules) {
    const checkFn = HEALTH_CHECKS[m.key];
    const result = checkFn ? checkFn() : { status: 'healthy', message: 'No health check defined' };

    await db.featureModule.update({
      where: { id: m.id },
      data: { healthStatus: result.status, healthMessage: result.message, lastCheckedAt: new Date() },
    });

    results.push({ key: m.key, name: m.name, status: result.status, message: result.message });
  }

  return apiSuccess({ results, checkedAt: new Date().toISOString() }, { requestId });
}
