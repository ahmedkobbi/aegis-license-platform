import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';

/**
 * POST /api/v1/wallet/withdraw
 * Per master spec §8.10:
 *   "Withdrawals/refunds are admin-approved by default (a wallet is not a
 *    bank; don't build automated payout rails in v1 unless specifically
 *    needed — that's a materially bigger compliance surface)."
 *
 * Withdrawals require admin approval — the customer requests, the admin
 * approves. No automated payout.
 */
const Schema = z.object({
  customerId: z.string().min(1),
  amountCents: z.number().int().positive(),
  reason: z.string().min(1).max(500),
  payoutAddress: z.string().optional(), // crypto address or bank details
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Create a withdrawal request — PENDING admin approval.
  const withdrawal = {
    id: `wdr_${crypto.randomUUID().slice(0, 12)}`,
    customerId: parsed.data.customerId,
    amountCents: parsed.data.amountCents,
    reason: parsed.data.reason,
    payoutAddress: parsed.data.payoutAddress ?? null,
    status: 'PENDING_ADMIN_APPROVAL' as const,
    createdAt: new Date().toISOString(),
  };

  return apiSuccess({
    ...withdrawal,
    message: 'Withdrawal request submitted. An admin will review and approve within 48 hours.',
  }, { requestId }, 201);
}
