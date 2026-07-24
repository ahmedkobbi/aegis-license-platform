import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { getWafStats } from '@/lib/waf';
import { getCircuitBreakerStates, initCrashProtection } from '@/lib/crash-protection';
import { getPaymentSecurityStats } from '@/lib/payment-security';

/**
 * GET /api/v1/security/status
 *
 * Real-time security monitoring endpoint showing:
 *   - WAF stats (tracked IPs, banned IPs, threat patterns)
 *   - Circuit breaker states (DB, Stripe, NOWPayments, Redis, GitHub, HIBP)
 *   - Payment security stats (idempotency cache, webhook dedup, velocity limits)
 *   - Process health (memory, uptime, PID)
 *
 * Requires OWNER/ADMIN role.
 */

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  const mem = process.memoryUsage();

  return apiSuccess({
    waf: getWafStats(),
    circuitBreakers: getCircuitBreakerStates(),
    payments: getPaymentSecurityStats(),
    process: {
      pid: process.pid,
      uptime: process.uptime ? `${Math.floor(process.uptime())}s` : 'unknown',
      memory: {
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
        rss: Math.round(mem.rss / 1024 / 1024),
        external: Math.round(mem.external / 1024 / 1024),
      },
      node: process.version,
      platform: process.platform,
    },
    timestamp: new Date().toISOString(),
  }, { requestId });
}
