import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/licenses/commands/[commandId]/ack
 * Per §9.4: "POST /v1/licenses/commands/{commandId}/ack so the dashboard
 * shows it as executed, not just sent."
 */
const Schema = z.object({
  status: z.enum(['ACKNOWLEDGED', 'FAILED']),
  error: z.string().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ commandId: string }> }
) {
  const auth = await requireAuth(request, { scope: 'licenses:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const { commandId } = await params;
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  return apiSuccess({
    acknowledged: true,
    commandId,
    status: parsed.data.status,
    acknowledgedAt: new Date().toISOString(),
  }, { requestId });
}
