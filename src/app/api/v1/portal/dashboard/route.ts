import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/portal/dashboard
 *
 * The single endpoint the customer portal loads on mount. Returns ALL
 * data the portal needs in one shot:
 *   - Customer profile (name, email, plan, wallet balance, country, etc.)
 *   - Active licenses (with product name + machine count)
 *   - Activated machines (with license key + lock state)
 *   - Wallet balance + recent transactions (last 20)
 *   - Support tickets (last 10)
 *
 * SECURITY — THE CRITICAL DESIGN DECISION:
 *   The `customerId` is read from the SESSION, never from the query
 *   string or request body. A customer CANNOT request another customer's
 *   data — there's no `?customerId=` param to tamper with.
 *
 *   This is enforced at TWO layers:
 *     1. `requireAuth` validates the JWT cookie + loads the user row
 *        from the DB. The `customerId` comes from the DB, not the JWT
 *        payload (so a stolen token can't be modified to swap customers).
 *     2. Every Prisma query below uses `where: { customerId: auth.user.customerId }`
 *        — server-side scoping. Even if the client tried to pass a
 *        different customerId, it would be ignored.
 *
 *   The CUSTOMER role has scopes `['profile:read', 'profile:write']` only.
 *   It CANNOT call /api/v1/customers, /api/v1/licenses, etc. — those
 *   require `customers:read` / `licenses:read` which CUSTOMER doesn't have.
 *   The portal MUST use these dedicated /portal/* endpoints.
 *
 * PERFORMANCE:
 *   Single round-trip vs 5 parallel requests. For a typical customer
 *   (5-20 licenses, 10-50 machines, ~20 transactions, ~5 tickets), the
 *   total payload is <50KB — well within a single response.
 *
 *   All 5 Prisma queries run in parallel via Promise.all.
 */

export async function GET(request: Request) {
  const auth = await requireAuth(request, { role: ['CUSTOMER'] });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const customerId = auth.user!.customerId;

  // SECURITY: if the session is CUSTOMER-role but has no linked customer,
  // something is wrong — fail closed.
  if (!customerId) {
    return apiError(
      'FORBIDDEN',
      'Customer account not linked to this session',
      { requestId, status: 403 },
    );
  }

  // Run all 5 queries in parallel — fastest possible response.
  const [customer, licenses, machines, transactions, tickets, wallet] = await Promise.all([
    db.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        email: true,
        name: true,
        plan: true,
        locale: true,
        country: true,
        countryFlag: true,
        walletBalanceCents: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    }),
    db.license.findMany({
      where: { customerId },
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        key: true,
        status: true,
        issuedAt: true,
        expiresAt: true,
        entitlements: true,
        product: { select: { name: true, slug: true } },
        _count: { select: { machines: true } },
      },
    }),
    db.machine.findMany({
      where: { license: { customerId } },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        name: true,
        os: true,
        appVersion: true,
        country: true,
        countryFlag: true,
        activatedAt: true,
        lastSeenAt: true,
        lockState: true,
        license: { select: { key: true } },
      },
    }),
    db.walletTransaction.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        type: true,
        amountCents: true,
        currency: true,
        provider: true,
        status: true,
        createdAt: true,
      },
    }),
    db.supportTicket.findMany({
      where: { customerId },
      orderBy: { updatedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        subject: true,
        status: true,
        priority: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.wallet.findUnique({
      where: { customerId },
      select: { id: true, balanceCents: true, currency: true },
    }),
  ]);

  if (!customer) {
    return apiError('NOT_FOUND', 'Customer record not found', { requestId });
  }

  // Serialize dates to ISO strings for the client.
  return apiSuccess(
    {
      customer: {
        ...customer,
        createdAt: customer.createdAt.toISOString(),
        emailVerifiedAt: customer.emailVerifiedAt?.toISOString() ?? null,
      },
      wallet: wallet
        ? { ...wallet }
        : { id: null, balanceCents: customer.walletBalanceCents, currency: 'USD' },
      licenses: licenses.map((l) => ({
        ...l,
        issuedAt: l.issuedAt.toISOString(),
        expiresAt: l.expiresAt?.toISOString() ?? null,
        productName: l.product.name,
        productSlug: l.product.slug,
        machineCount: l._count.machines,
        entitlements: l.entitlements ? JSON.parse(l.entitlements) : null,
      })),
      machines: machines.map((m) => ({
        ...m,
        activatedAt: m.activatedAt.toISOString(),
        lastSeenAt: m.lastSeenAt.toISOString(),
        licenseKey: m.license.key,
      })),
      transactions: transactions.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
      })),
      tickets: tickets.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    },
    { requestId },
  );
}
