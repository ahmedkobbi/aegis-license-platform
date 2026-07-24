import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { evaluateAllRules } from '@/lib/lifecycle-engine';
import { processPendingDeliveries } from '@/lib/webhook-engine';
import { checkExpiredEvidence, autoCollectEvidence } from '@/lib/compliance-engine';
import { processPayouts } from '@/lib/partner-engine';

/**
 * POST /api/v1/cron
 * Cron job endpoint — runs all background tasks.
 *
 * In production, this is called every 15 minutes by a cron service
 * (GitHub Actions, Vercel Cron, external cron).
 *
 * SECURITY:
 *   - Protected by a shared secret (CRON_SECRET env var)
 *   - Rejects requests without the correct header
 *   - Each task is independent — one failing doesn't stop the others
 *
 * Tasks:
 *   1. Evaluate lifecycle rules (license.expiring, tamper.detected, etc.)
 *   2. Process pending webhook deliveries (with retry + backoff)
 *   3. Check for expired compliance evidence
 *   4. Auto-collect compliance evidence from system data
 *   5. Process partner commission payouts (1st of month)
 */

export async function POST(request: Request) {
  const requestId = generateRequestId();

  // ── Auth: shared secret ───────────────────────────────────────────────
  const cronSecret = process.env.CRON_SECRET;
  const providedSecret = request.headers.get('x-cron-secret');

  if (!cronSecret) {
    return apiError('SERVICE_UNAVAILABLE', 'CRON_SECRET not configured', { requestId, status: 503 });
  }

  if (providedSecret !== cronSecret) {
    return apiError('UNAUTHORIZED', 'Invalid cron secret', { requestId, status: 401 });
  }

  const results: Record<string, unknown> = {};

  // ── 1. Lifecycle rules ────────────────────────────────────────────────
  try {
    results.lifecycleRules = await evaluateAllRules();
  } catch (e) {
    results.lifecycleRules = { error: (e as Error).message };
  }

  // ── 2. Webhook deliveries ─────────────────────────────────────────────
  try {
    results.webhookDeliveries = await processPendingDeliveries(50);
  } catch (e) {
    results.webhookDeliveries = { error: (e as Error).message };
  }

  // ── 3. Compliance evidence expiry check ───────────────────────────────
  try {
    const orgs = await db.organization.findMany({ select: { id: true } });
    let totalExpired = 0;
    for (const org of orgs) {
      const expired = await checkExpiredEvidence(org.id);
      totalExpired += expired.length;
    }
    results.complianceExpired = totalExpired;
  } catch (e) {
    results.complianceExpired = { error: (e as Error).message };
  }

  // ── 4. Auto-collect compliance evidence ───────────────────────────────
  try {
    const orgs = await db.organization.findMany({ select: { id: true } });
    let totalCollected = 0;
    for (const org of orgs) {
      totalCollected += await autoCollectEvidence(org.id);
    }
    results.complianceAutoCollected = totalCollected;
  } catch (e) {
    results.complianceAutoCollected = { error: (e as Error).message };
  }

  // ── 5. Partner payouts (only on 1st of month) ─────────────────────────
  const dayOfMonth = new Date().getDate();
  if (dayOfMonth === 1) {
    try {
      results.partnerPayouts = await processPayouts();
    } catch (e) {
      results.partnerPayouts = { error: (e as Error).message };
    }
  }

  return apiSuccess({ executedAt: new Date().toISOString(), results }, { requestId });
}
