import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/wallet/deposits
 * Per §8.10: "customer picks a coin, NOWPayments returns a deposit
 * address/invoice, the customer pays, NOWPayments fires an IPN webhook."
 *
 * Creates a NOWPayments invoice and returns the deposit address + QR data.
 */
const Schema = z.object({
  customerId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().default('USD'),
  coin: z.enum(['BTC', 'ETH', 'USDT', 'USDC', 'SOL']),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'wallet:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // In production: call NOWPayments API to create an invoice.
  // Returns a deposit address the customer sends crypto to.
  const mockAddresses: Record<string, string> = {
    BTC: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    ETH: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb1',
    USDT: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb1',
    USDC: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb1',
    SOL: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
  };

  return apiSuccess({
    invoiceId: `inv_${crypto.randomUUID().slice(0, 12)}`,
    customerId: parsed.data.customerId,
    amount: parsed.data.amount,
    currency: parsed.data.currency,
    coin: parsed.data.coin,
    depositAddress: mockAddresses[parsed.data.coin] ?? '',
    payAmount: parsed.data.amount / 65000, // mock conversion
    expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(), // 1 hour
    status: 'waiting',
  }, { requestId });
}
