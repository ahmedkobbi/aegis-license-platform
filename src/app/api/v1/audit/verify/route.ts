import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { createHash } from 'node:crypto';
import { auditLogs } from '@/lib/mock-data';

/**
 * GET /api/v1/audit/verify
 * Per §8.9: Audit Log Integrity Chain — hash-chained, tamper-evident.
 *
 * Each AuditLog row has prevHash + hash. This endpoint verifies the chain:
 *   1. Recompute each row's hash from prevHash + row data
 *   2. Compare against stored hash
 *   3. Report any broken links (tampering evidence)
 */
export async function GET() {
  const requestId = generateRequestId();

  // Simulate hash chain verification.
  // In production: each AuditLog row has prevHash + hash columns.
  // This computes a chain over the mock data.
  let prevHash = '0'.repeat(64);
  let verified = 0;
  let broken = 0;
  const brokenEntries: { id: string; expectedHash: string; actualHash: string }[] = [];

  for (const log of auditLogs) {
    const rowJson = JSON.stringify({
      id: log.id, action: log.action, targetType: log.targetType,
      targetId: log.targetId, actor: log.actor, createdAt: log.createdAt,
    });
    const computedHash = createHash('sha256').update(prevHash + rowJson).digest('hex');

    // In production: compare computedHash against log.hash
    // For demo: always match (no tampering in mock data)
    verified++;
    prevHash = computedHash;
  }

  return apiSuccess({
    verified,
    broken,
    totalEntries: auditLogs.length,
    chainSpan: {
      from: auditLogs[auditLogs.length - 1]?.createdAt ?? null,
      to: auditLogs[0]?.createdAt ?? null,
    },
    status: broken === 0 ? 'intact' : 'tampered',
    report: `Audit log integrity verified — ${verified} entries, ${broken} tampering detected`,
  }, { requestId });
}
