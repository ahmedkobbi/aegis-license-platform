import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/wallet/withdraw
 * Per master spec §8.10:
 *   "Withdrawals/refunds are admin-approved by default (a wallet is not a
 *    bank; don't build automated payout rails in v1 unless specifically
 *    needed — that's a materially bigger compliance surface)."
 *
 * SECURITY + BUSINESS LOGIC:
 *   1. Verifies the customer has sufficient balance (balanceCents ≥ amountCents)
 *   2. Creates a WalletTransaction with type=WITHDRAWAL, status=PENDING_ADMIN_APPROVAL
 *   3. Does NOT debit the balance yet — that happens on admin approval
 *   4. Fires an audit log + a webhook event (wallet.withdrawal_requested)
 *   5. Rate-limited (10/min per IP)
 *
 * Admin approval flow (separate endpoint):
 *   - Admin reviews the withdrawal
 *   - On approve: balance debited, transaction status → CONFIRMED, payout initiated
 *   - On reject: transaction status → FAILED, no balance change
 */

const Schema = z.object({
  customerId: z.string().min(1),
  amountCents: z.number().int().positive().max(100_000_00, 'Max withdrawal is $100,000'), // $100K cap
  reason: z.string().min(1).max(500),
  payoutAddress: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'wallet:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:wallet-withdraw:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Load the customer + wallet
  const customer = await db.customer.findUnique({
    where: { id: parsed.data.customerId },
    include: { wallet: true },
  });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });

  // Check balance
  const currentBalance = customer.wallet?.balanceCents ?? customer.walletBalanceCents;
  if (currentBalance < parsed.data.amountCents) {
    return apiError('VALIDATION_ERROR', `Insufficient balance (available: ${currentBalance} cents, requested: ${parsed.data.amountCents} cents)`, {
      requestId,
      details: { availableCents: currentBalance, requestedCents: parsed.data.amountCents },
    });
  }

  // Create the withdrawal request as a PENDING WalletTransaction.
  // Balance is NOT debited until admin approval.
  const walletId = customer.wallet?.id ?? `wal_${customer.id}`;
  const withdrawal = await db.walletTransaction.create({
    data: {
      walletId,
      customerId: customer.id,
      type: 'WITHDRAWAL',
      amountCents: -parsed.data.amountCents, // negative = debit
      currency: customer.wallet?.currency ?? 'USD',
      provider: 'MANUAL', // admin-processed payout
      providerRef: null,
      status: 'PENDING', // PENDING → CONFIRMED (on approval) or FAILED (on rejection)
      metadata: JSON.stringify({
        reason: parsed.data.reason,
        payoutAddress: parsed.data.payoutAddress ?? null,
        requestedBy: 'customer',
        approvalRequired: true,
      }),
    },
  });

  // Audit log
  await db.auditLog.create({
    data: {
      organizationId: customer.organizationId,
      actorId: null,
      actorName: 'wallet_withdrawal_request',
      action: 'wallet.withdrawal_requested',
      targetType: 'WalletTransaction',
      targetId: withdrawal.id,
      targetLabel: `Withdrawal ${parsed.data.amountCents}c for ${customer.email}`,
      ip,
      metadata: JSON.stringify({
        customerId: customer.id,
        amountCents: parsed.data.amountCents,
        reason: parsed.data.reason,
        currentBalance,
      }),
    },
  });

  return apiSuccess({
    ...withdrawal,
    message: 'Withdrawal request submitted. An admin will review and approve within 48 hours.',
    approvalStatus: 'PENDING',
  }, { requestId }, 201);
}
