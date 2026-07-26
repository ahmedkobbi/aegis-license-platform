import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/wallet/balance
 * Returns the total custodied wallet balance across all customers.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'wallet:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();

  const [totalAgg, stripeAgg, nowpayAgg] = await Promise.all([
    db.customer.aggregate({ _sum: { walletBalanceCents: true } }),
    db.walletTransaction.aggregate({
      where: { provider: 'STRIPE', status: 'CONFIRMED' },
      _sum: { amountCents: true },
    }),
    db.walletTransaction.aggregate({
      where: { provider: 'NOWPAYMENTS', status: 'CONFIRMED' },
      _sum: { amountCents: true },
    }),
  ]);

  return apiSuccess(
    {
      totalBalanceCents: totalAgg._sum.walletBalanceCents ?? 0,
      stripeTotalCents: stripeAgg._sum.amountCents ?? 0,
      nowpaymentsTotalCents: nowpayAgg._sum.amountCents ?? 0,
    },
    { requestId },
  );
}
