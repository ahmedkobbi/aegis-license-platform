import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { runDarkWebScan } from '@/lib/darkweb-engine';
import { isFeatureAvailable } from '@/lib/env';
import { z } from 'zod';

/**
 * POST /api/v1/dark-web/scan
 * Per §8.11: Dark Web Monitoring — scan for leaked license keys + credentials.
 *
 * Uses the REAL dark web scan engine (src/lib/darkweb-engine.ts) which:
 *   - Searches GitHub Code Search API for license key prefixes
 *   - Scans GitHub Gists for leaked keys
 *   - Checks HaveIBeenPwned API for breached emails
 *   - Pattern-matches for AEGIS-XXXX-XXXX-XXXX-XXXX format
 *
 * SECURITY:
 *   - Requires ADMIN/OWNER role
 *   - Rate-limited (5/hour — scans are expensive)
 *   - License keys matched with PREFIX ONLY (first 12 chars + mask)
 *   - Findings stored with masked values (never the full credential)
 *   - Deduplicated by (source, matchedValue hash)
 */
const Schema = z.object({
  scanType: z.enum(['license_keys', 'credentials', 'domains', 'emails']),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:darkweb-scan:${ip}`, { limit: 5, windowMs: 3600_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Max 5 scans per hour', { requestId, status: 429 });

  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Create the scan record
  const scan = await db.darkWebScan.create({
    data: {
      organizationId: auth.user!.organizationId,
      scanType: parsed.data.scanType,
      status: 'running',
      startedAt: new Date(),
    },
  });

  // ── Run the REAL scan engine ──────────────────────────────────────────
  // The engine calls actual public APIs (GitHub, HIBP) to search for leaked data.
  // If no API keys are configured (GITHUB_TOKEN, HIBP_API_KEY), the engine
  // returns empty results (it does NOT fake findings).
  const scanResult = await runDarkWebScan(parsed.data.scanType, auth.user!.organizationId);

  // Update the scan record
  await db.darkWebScan.update({
    where: { id: scan.id },
    data: {
      status: 'completed',
      sourceCount: scanResult.sourceCount,
      breachCount: scanResult.breachCount,
      matchedCount: scanResult.findings.length,
      completedAt: new Date(),
    },
  });

  // Store the findings
  for (const finding of scanResult.findings) {
    await db.darkWebFinding.create({
      data: {
        scanId: scan.id,
        ...finding,
        firstSeenAt: new Date(finding.firstSeenAt),
        lastSeenAt: new Date(finding.lastSeenAt),
      },
    });
  }

  // Audit log
  await db.auditLog.create({
    data: {
      organizationId: auth.user!.organizationId,
      actorId: auth.user!.id,
      actorName: auth.user!.email,
      action: 'darkweb.scan',
      targetType: 'DarkWebScan',
      targetId: scan.id,
      targetLabel: `${parsed.data.scanType} scan`,
      ip,
      metadata: JSON.stringify({
        findings: scanResult.findings.length,
        sources: scanResult.sourceCount,
        breaches: scanResult.breachCount,
        githubEnabled: isFeatureAvailable('darkweb-github'),
        hibpEnabled: isFeatureAvailable('darkweb-hibp'),
      }),
    },
  }).catch(() => {});

  return apiSuccess({
    scan: { ...scan, status: 'completed', matchedCount: scanResult.findings.length },
    findings: scanResult.findings,
  }, { requestId }, 201);
}
