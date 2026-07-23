import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { isFeatureAvailable } from '@/lib/env';

/**
 * GET /api/health
 * Health check with dependency probes.
 *
 * Returns the status of all external dependencies:
 *   - Database (Prisma connection)
 *   - Feature availability (Stripe, NFT, Dark Web, etc.)
 *   - Uptime + version
 *
 * This endpoint is NOT auth-protected — it's used by load balancers
 * and monitoring systems to check if the service is healthy.
 */
export async function GET() {
  const requestId = generateRequestId();
  const checks: Record<string, { status: string; latencyMs?: number }> = {};

  // ── Database probe ────────────────────────────────────────────────────
  try {
    const start = Date.now();
    await db.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - start;
    checks.database = { status: 'healthy', latencyMs };
  } catch (e) {
    checks.database = { status: 'unhealthy' };
    return apiError('SERVICE_UNAVAILABLE', 'Database connection failed', { requestId, status: 503 });
  }

  // ── Feature availability ──────────────────────────────────────────────
  checks.features = {
    status: 'reported',
    stripe: isFeatureAvailable('stripe') ? 'available' : 'not_configured',
    nowpayments: isFeatureAvailable('nowpayments') ? 'available' : 'not_configured',
    darkwebGithub: isFeatureAvailable('darkweb-github') ? 'available' : 'not_configured',
    darkwebHibp: isFeatureAvailable('darkweb-hibp') ? 'available' : 'not_configured',
    nftReal: isFeatureAvailable('nft-real') ? 'available' : 'simulated',
    ipfs: isFeatureAvailable('ipfs') ? 'available' : 'not_configured',
    mapbox: isFeatureAvailable('mapbox') ? 'available' : 'not_configured',
    jwt: isFeatureAvailable('jwt') ? 'available' : 'not_configured',
  };

  return apiSuccess({
    status: 'healthy',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime ? `${Math.floor(process.uptime())}s` : 'unknown',
    checks,
  }, { requestId });
}
