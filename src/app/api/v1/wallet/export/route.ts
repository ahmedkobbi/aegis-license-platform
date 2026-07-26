import { generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/wallet/export?customerId=X
 * Per master spec §8.10:
 *   "Full transaction history in the customer portal (deposits, spends
 *    against licenses, refunds), exportable as CSV."
 *
 * Returns a CSV file with all wallet transactions for the customer.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'wallet:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const customerId = url.searchParams.get('customerId');

  if (!customerId) {
    return new Response(
      JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'customerId is required', requestId } }),
      { status: 422, headers: { 'content-type': 'application/json' } },
    );
  }

  const customer = await db.customer.findUnique({ where: { id: customerId } });
  const txns = await db.walletTransaction.findMany({
    where: { customerId },
    orderBy: { createdAt: 'desc' },
  });

  // Build CSV
  const headers = ['ID', 'Type', 'Amount (cents)', 'Currency', 'Provider', 'Provider Ref', 'Status', 'Date'];
  const rows = txns.map((t) => [
    t.id,
    t.type,
    String(t.amountCents),
    t.currency,
    t.provider,
    t.providerRef ?? '',
    t.status,
    t.createdAt.toISOString(),
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${cell}"`).join(','))
    .join('\n');

  return new Response(csv, {
    headers: {
      'content-type': 'text/csv',
      'content-disposition': `attachment; filename="wallet-transactions-${customerId}-${new Date().toISOString().slice(0, 10)}.csv"`,
      'x-request-id': requestId,
    },
  });
}
