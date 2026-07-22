import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { customers, walletTransactions } from '@/lib/mock-data';

/**
 * GET /api/v1/wallet/balance
 * Returns the total custodied wallet balance across all customers.
 */
export async function GET() {
  const requestId = generateRequestId();
  const total = customers.reduce((s, c) => s + c.walletBalanceCents, 0);
  const stripeTotal = walletTransactions.filter((w) => w.provider === 'STRIPE' && w.status === 'CONFIRMED').reduce((s, w) => s + w.amountCents, 0);
  const nowpayTotal = walletTransactions.filter((w) => w.provider === 'NOWPAYMENTS' && w.status === 'CONFIRMED').reduce((s, w) => s + w.amountCents, 0);
  return apiSuccess({ totalBalanceCents: total, stripeTotalCents: stripeTotal, nowpaymentsTotalCents: nowpayTotal }, { requestId });
}
