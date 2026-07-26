import { metrics } from '@/lib/metrics';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/metrics
 *
 * Prometheus-compatible metrics endpoint. Returns all counters + histograms
 * in the standard text exposition format for scraping by Prometheus/VictoriaMetrics.
 *
 * SECURITY:
 *   - Auth required (any authenticated user can read metrics)
 *   - In production, restrict to monitoring service accounts via IP allowlist
 *     or a dedicated `metrics:read` scope
 *
 * The endpoint also includes live DB-backed counts (license count, customer
 * count, etc.) as gauges — these are queried on each scrape (every 15-30s
 * typically) so they're always fresh.
 *
 * PROMETHEUS SCRAPE CONFIG:
 *   - job_name: 'aegis-api'
 *     scrape_interval: 15s
 *     metrics_path: /api/v1/metrics
 *     static_configs:
 *       - targets: ['api.aegis-demo.io']
 *     bearer_token: '<api-key-with-metrics:read-scope>'
 */

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  // ── Live DB-backed gauges (queried on each scrape) ───────────────────
  const [
    licenseCount,
    customerCount,
    machineCount,
    activeSessionCount,
    pendingWebhookCount,
    auditLogCount,
  ] = await Promise.all([
    db.license.count(),
    db.customer.count(),
    db.machine.count(),
    db.refreshToken.count({ where: { revokedAt: null } }),
    db.webhookDelivery.count({ where: { status: { in: ['PENDING', 'RETRYING'] } } }),
    db.auditLog.count(),
  ]);

  // Add gauges to the export.
  const lines: string[] = [];
  lines.push('# HELP aegis_licenses_total Total licenses in the system');
  lines.push('# TYPE aegis_licenses_total gauge');
  lines.push(`aegis_licenses_total ${licenseCount}`);

  lines.push('# HELP aegis_customers_total Total customers');
  lines.push('# TYPE aegis_customers_total gauge');
  lines.push(`aegis_customers_total ${customerCount}`);

  lines.push('# HELP aegis_machines_total Total activated machines');
  lines.push('# TYPE aegis_machines_total gauge');
  lines.push(`aegis_machines_total ${machineCount}`);

  lines.push('# HELP aegis_active_sessions_total Active (non-revoked) refresh token sessions');
  lines.push('# TYPE aegis_active_sessions_total gauge');
  lines.push(`aegis_active_sessions_total ${activeSessionCount}`);

  lines.push('# HELP aegis_webhook_queue_depth Pending + retrying webhook deliveries');
  lines.push('# TYPE aegis_webhook_queue_depth gauge');
  lines.push(`aegis_webhook_queue_depth ${pendingWebhookCount}`);

  lines.push('# HELP aegis_audit_log_entries_total Total audit log entries');
  lines.push('# TYPE aegis_audit_log_entries_total gauge');
  lines.push(`aegis_audit_log_entries_total ${auditLogCount}`);

  // Append the in-memory counters + histograms.
  const promText = metrics.export();

  return new Response(lines.join('\n') + '\n' + promText, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
