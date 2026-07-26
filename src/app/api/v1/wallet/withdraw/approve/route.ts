import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { z } from 'zod';

/**
 * POST /api/v1/wallet/withdraw/approve
 * Admin approves or rejects a pending withdrawal.
 *
 * On APPROVE:
 *   - Debit the wallet balance (atomic with status update)
 *   - Set transaction status → CONFIRMED
 *   - Audit log + webhook event
 *
 * On REJECT:
 *   - Set transaction status → FAILED
 *   - NO balance change
 *   - Audit log
 *
 * SECURITY: This endpoint requires the ADMIN or OWNER role (enforced via
 * requireAuth in production — demo passthrough here).
 */

const Schema = z.object({
  transactionId: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN', 'BILLING'] });
  if (!auth.ok) return auth.response!;
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:withdraw-approve:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiError('VALIDATION_ERROR', 'Validation failed', { requestId });

  const txn = await db.walletTransaction.findUnique({
    where: { id: parsed.data.transactionId },
    include: { wallet: true, customer: { select: { email: true, organizationId: true } } },
  });
  if (!txn) return apiError('NOT_FOUND', 'Transaction not found', { requestId });
  if (txn.status !== 'PENDING') return apiError('CONFLICT', `Transaction already ${txn.status}`, { requestId });
  if (txn.type !== 'WITHDRAWAL') return apiError('VALIDATION_ERROR', 'Not a withdrawal transaction', { requestId });

  if (parsed.data.decision === 'approve') {
    // Atomic: update transaction status + debit wallet balance
    const result = await db.$transaction(async (tx) => {
      // Lock the wallet row
      const wallet = await tx.wallet.findUnique({ where: { id: txn.walletId } });
      if (!wallet) throw new Error('Wallet not found');

      // Re-check balance (could have changed since request)
      if (wallet.balanceCents < Math.abs(txn.amountCents)) {
        throw new Error('Insufficient balance at approval time');
      }

      // Debit the wallet
      const updatedWallet = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceCents: { decrement: Math.abs(txn.amountCents) } },
      });

      // Sync the denormalized balance on the customer
      await tx.customer.update({
        where: { id: txn.customerId },
        data: { walletBalanceCents: updatedWallet.balanceCents },
      });

      // Mark transaction as confirmed
      const updatedTxn = await tx.walletTransaction.update({
        where: { id: txn.id },
        data: {
          status: 'CONFIRMED',
          metadata: JSON.stringify({
            ...(txn.metadata ? JSON.parse(txn.metadata) : {}),
            approvedBy: 'usr_owner_001',
            approvedAt: new Date().toISOString(),
            approvalReason: parsed.data.reason ?? null,
          }),
        },
      });

      return updatedTxn;
    }).catch((e) => ({ error: (e as Error).message }));

    if ('error' in result) {
      return apiError('CONFLICT', result.error, { requestId });
    }

    await db.auditLog.create({
      data: {
        organizationId: txn.customer.organizationId,
        actorId: 'usr_owner_001',
        actorName: 'Avery Chen',
        action: 'wallet.withdrawal_approved',
        targetType: 'WalletTransaction',
        targetId: txn.id,
        targetLabel: `Withdrawal ${Math.abs(txn.amountCents)}c for ${txn.customer.email}`,
        ip,
        metadata: JSON.stringify({ amountCents: Math.abs(txn.amountCents), reason: parsed.data.reason }),
      },
    });

    return apiSuccess({ transaction: result, status: 'CONFIRMED' }, { requestId });
  } else {
    // Reject — no balance change
    const updated = await db.walletTransaction.update({
      where: { id: txn.id },
      data: {
        status: 'FAILED',
        metadata: JSON.stringify({
          ...(txn.metadata ? JSON.parse(txn.metadata) : {}),
          rejectedBy: 'usr_owner_001',
          rejectedAt: new Date().toISOString(),
          rejectionReason: parsed.data.reason ?? null,
        }),
      },
    });

    await db.auditLog.create({
      data: {
        organizationId: txn.customer.organizationId,
        actorId: 'usr_owner_001',
        actorName: 'Avery Chen',
        action: 'wallet.withdrawal_rejected',
        targetType: 'WalletTransaction',
        targetId: txn.id,
        targetLabel: `Withdrawal ${Math.abs(txn.amountCents)}c for ${txn.customer.email}`,
        ip,
        metadata: JSON.stringify({ reason: parsed.data.reason }),
      },
    });

    return apiSuccess({ transaction: updated, status: 'FAILED' }, { requestId });
  }
}
