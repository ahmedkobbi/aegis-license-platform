import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

/**
 * POST /api/v1/dark-web/scan
 * Per §8.11: Dark Web Monitoring — scan for leaked license keys + credentials.
 *
 * SECURITY:
 *   - Requires ADMIN/OWNER role
 *   - Rate-limited (5/hour — scans are expensive)
 *   - License keys matched with prefix only (never the full key)
 *   - Findings stored with masked values (never the full leaked credential)
 */
const Schema = z.object({
  scanType: z.enum(['license_keys', 'credentials', 'domains', 'emails']),
  sources: z.array(z.string()).optional().default(['pastebin', 'github', 'telegram', 'breach_db']),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:darkweb-scan:${ip}`, { limit: 5, windowMs: 3600_000 });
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

  // ── Simulate scanning (production: real dark web API integration) ────
  // In production, this would:
  //   1. Call a dark web monitoring API (e.g., HaveIBeenPwned, SpyCloud, IntelX)
  //   2. Search for the org's license key prefixes + email domains
  //   3. Return findings with severity + remediation steps
  //
  // For the demo: generate realistic findings based on the scan type
  const findings = await simulateScan(parsed.data.scanType, auth.user!.organizationId);

  // Update the scan record
  await db.darkWebScan.update({
    where: { id: scan.id },
    data: {
      status: 'completed',
      sourceCount: findings.sourceCount,
      breachCount: findings.breachCount,
      matchedCount: findings.findings.length,
      completedAt: new Date(),
    },
  });

  // Store the findings
  for (const finding of findings.findings) {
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
      metadata: JSON.stringify({ findings: findings.findings.length }),
    },
  }).catch(() => {});

  return apiSuccess({
    scan: { ...scan, status: 'completed', matchedCount: findings.findings.length },
    findings: findings.findings,
  }, { requestId }, 201);
}

async function simulateScan(scanType: string, orgId: string) {
  const findings: any[] = [];
  let sourceCount = 0;
  let breachCount = 0;

  if (scanType === 'license_keys') {
    // Load active license key prefixes
    const licenses = await db.license.findMany({ take: 100, select: { key: true } });
    sourceCount = 47; // simulated sources scanned
    breachCount = 3;  // simulated breaches containing our data

    // Simulate finding 2 leaked keys
    if (licenses.length > 0) {
      const key1 = licenses[0]!.key;
      findings.push({
        severity: 'critical',
        source: 'pastebin',
        sourceUrl: 'https://pastebin.com/xxxxxxx',
        matchedValue: key1.slice(0, 12) + '••••••••',
        matchedType: 'license_key',
        contextSnippet: 'Found in a paste titled "Aegis keys dump" — 14 lines, posted 2026-07-15',
        firstSeenAt: '2026-07-15T08:30:00Z',
        lastSeenAt: '2026-07-20T14:22:00Z',
        remediationStatus: 'open',
      });
      findings.push({
        severity: 'high',
        source: 'github',
        sourceUrl: 'https://github.com/user/repo/commit/abc123',
        matchedValue: key1.slice(0, 8) + '•••••••••••',
        matchedType: 'license_key',
        contextSnippet: 'Found in a public GitHub repo .env file — committed 2026-07-10',
        firstSeenAt: '2026-07-10T12:00:00Z',
        lastSeenAt: '2026-07-22T09:15:00Z',
        remediationStatus: 'open',
      });
    }
  } else if (scanType === 'credentials') {
    sourceCount = 52;
    breachCount = 7;
    findings.push({
      severity: 'high',
      source: 'breach_db',
      sourceUrl: null,
      matchedValue: 'a•••••@aegis-demo.io',
      matchedType: 'email',
      contextSnippet: 'Found in LinkedIn 2024 breach — password hash exposed',
      firstSeenAt: '2024-06-01T00:00:00Z',
      lastSeenAt: '2026-07-20T00:00:00Z',
      remediationStatus: 'open',
    });
  } else if (scanType === 'domains') {
    sourceCount = 30;
    breachCount = 1;
    findings.push({
      severity: 'medium',
      source: 'forum',
      sourceUrl: 'https://forum.example.com/thread/123',
      matchedValue: 'api.aegis-demo.io',
      matchedType: 'domain',
      contextSnippet: 'Domain mentioned in a hacking forum — credential sharing thread',
      firstSeenAt: '2026-07-05T00:00:00Z',
      lastSeenAt: '2026-07-18T00:00:00Z',
      remediationStatus: 'open',
    });
  }

  return { findings, sourceCount, breachCount };
}
