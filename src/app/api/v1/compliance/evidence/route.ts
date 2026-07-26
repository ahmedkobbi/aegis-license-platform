import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

const Schema = z.object({
  framework: z.enum(['GDPR', 'SOC2', 'ISO27001', 'HIPAA', 'PCI_DSS']),
  control: z.string().min(1).max(50),
  evidenceType: z.enum(['screenshot', 'log_export', 'config', 'policy_doc', 'audit_report']),
  evidenceUrl: z.string().url().optional(),
  validFrom: z.string().datetime(),
  validUntil: z.string().datetime().optional(),
  notes: z.string().max(500).optional(),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { scope: 'audit:read' });
  if (!auth.ok) return auth.response!;

  const url = new URL(request.url);
  const framework = url.searchParams.get('framework');

  const evidence = await db.complianceEvidence.findMany({
    where: {
      organizationId: auth.user!.organizationId,
      ...(framework ? { framework } : {}),
    },
    orderBy: { createdAt: 'desc' },
  });

  const summary = {
    GDPR: evidence.filter((e) => e.framework === 'GDPR').length,
    SOC2: evidence.filter((e) => e.framework === 'SOC2').length,
    ISO27001: evidence.filter((e) => e.framework === 'ISO27001').length,
    HIPAA: evidence.filter((e) => e.framework === 'HIPAA').length,
    PCI_DSS: evidence.filter((e) => e.framework === 'PCI_DSS').length,
    approved: evidence.filter((e) => e.status === 'approved').length,
    pending: evidence.filter((e) => e.status === 'under_review').length,
    expired: evidence.filter((e) => e.validUntil && e.validUntil < new Date()).length,
  };

  return apiSuccess({ evidence, summary }, { requestId, total: evidence.length });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const evidence = await db.complianceEvidence.create({
    data: {
      organizationId: auth.user!.organizationId,
      framework: parsed.data.framework,
      control: parsed.data.control,
      evidenceType: parsed.data.evidenceType,
      evidenceUrl: parsed.data.evidenceUrl,
      status: 'collected',
      collectedBy: auth.user!.id,
      validFrom: new Date(parsed.data.validFrom),
      validUntil: parsed.data.validUntil ? new Date(parsed.data.validUntil) : null,
      notes: parsed.data.notes,
    },
  });

  return apiSuccess(evidence, { requestId }, 201);
}
