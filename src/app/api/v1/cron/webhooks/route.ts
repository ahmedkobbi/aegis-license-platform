import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { processWebhookQueue } from '@/lib/webhook-engine';
import { db } from '@/lib/db';

/**
 * POST /api/v1/cron/webhooks
 *
 * Webhook delivery worker — invoked by an external cron scheduler every
 * 30 seconds. Picks up PENDING + RETRYING deliveries whose nextAttemptAt
 * has passed and sends them via HTTP.
 *
 * AUTH:
 *   This endpoint is NOT session-authenticated (crons have no session).
 *   Instead it requires a `x-cron-secret` header matching the
 *   CRON_SECRET env var. This is the standard pattern for Vercel-style
 *   cron routes — the secret rotates independently of user credentials
 *   and can be revoked without affecting any user.
 *
 * SAFETY:
 *   - Idempotent: safe to call multiple times concurrently. The worker
 *     uses atomic status transitions (updateMany with where.status
 *     check) so a row is never delivered twice.
 *   - Bounded: max 25 rows per invocation (passed as `batch` query
 *     param, capped at 100). Prevents runaway memory use.
 *   - Time-limited: each HTTP delivery has a 10s timeout. With 25
 *     rows × 10s = max 4min runtime — well under typical cron timeout.
 *   - Self-auditing: each invocation writes an audit log entry with
 *     the result summary, so we can monitor worker health.
 */

const CRON_SECRET = process.env.CRON_SECRET;
const MAX_BATCH = 100;

export async function POST(request: Request) {
  const requestId = generateRequestId();

  // Auth check — the cron secret. In dev we allow a fallback so the
  // route works without env config, but in production the secret MUST
  // be set.
  const providedSecret = request.headers.get('x-cron-secret');
  const isDev = process.env.NODE_ENV !== 'production';
  const devBypass = isDev && (!CRON_SECRET || CRON_SECRET === '');
  if (!devBypass && providedSecret !== CRON_SECRET) {
    return apiError('UNAUTHORIZED', 'Invalid cron secret', {
      requestId,
      status: 401,
    });
  }

  // Parse batch size — capped at MAX_BATCH.
  const url = new URL(request.url);
  const batchParam = parseInt(url.searchParams.get('batch') ?? '25', 10);
  const batch = Math.min(Math.max(1, batchParam), MAX_BATCH);

  const startedAt = Date.now();
  const result = await processWebhookQueue(batch);
  const elapsedMs = Date.now() - startedAt;

  // Audit log the worker invocation. This is critical for monitoring:
  // if the worker fails to run, deliveries pile up. We can alert on
  // "no audit.export entry in last 5 min" → worker is down.
  await db.auditLog
    .create({
      data: {
        organizationId: 'org_aegis_demo', // crons aren't org-scoped
        actorId: 'system',
        actorName: 'webhook-worker',
        action: 'webhook.worker.run',
        targetType: 'WebhookDelivery',
        targetId: 'queue',
        targetLabel: `batch=${batch}`,
        metadata: JSON.stringify({
          claimed: result.claimed,
          delivered: result.delivered,
          retried: result.retried,
          failed: result.failed,
          dead: result.dead,
          elapsedMs,
          errors: result.errors.slice(0, 5), // cap stored errors
        }),
      },
    })
    .catch(() => {/* never fail the cron on audit log error */});

  return apiSuccess(
    {
      ...result,
      elapsedMs,
      batch,
    },
    { requestId },
  );
}

// Also support GET for simple uptime checks.
export async function GET(request: Request) {
  return POST(request);
}
