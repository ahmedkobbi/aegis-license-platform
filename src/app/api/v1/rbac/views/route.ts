import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/rbac/views
 * Per §8.1: "Role-Based Dashboard Views — each role sees a tailored layout."
 *
 * Returns the per-role navigation + dashboard configuration. The frontend
 * uses this to render the appropriate sidebar + default landing view for
 * the signed-in user's role.
 *
 * Roles (per CASL RBAC):
 *   - OWNER:   full access — everything visible
 *   - ADMIN:   everything except organization billing settings
 *   - BILLING: wallet, transactions, dunning, invoices, coupons
 *   - SUPPORT: customers, tickets, impersonation, audit (read-only on most)
 *   - READONLY: dashboards + audit only — no mutating actions
 *   - DEVELOPER: SDK builds + API keys + webhooks (no customer data)
 */

const ROLE_VIEWS: Record<string, { nav: string[]; landing: string; canMutate: boolean; description: string }> = {
  OWNER: {
    nav: ['overview', 'revenue', 'intelligence', 'licenses', 'lifecycle', 'customers', 'machines', 'audit', 'wallet', 'usage', 'entitlements', 'support', 'sessions', 'enterprise', 'settings'],
    landing: 'overview',
    canMutate: true,
    description: 'Full access. Can configure organization, billing, and security settings.',
  },
  ADMIN: {
    nav: ['overview', 'revenue', 'intelligence', 'licenses', 'lifecycle', 'customers', 'machines', 'audit', 'wallet', 'usage', 'entitlements', 'support', 'sessions', 'enterprise'],
    landing: 'overview',
    canMutate: true,
    description: 'Operational admin. Can manage licenses, machines, and support. Cannot change org billing.',
  },
  BILLING: {
    nav: ['overview', 'revenue', 'wallet', 'usage', 'customers', 'support'],
    landing: 'wallet',
    canMutate: true,
    description: 'Billing-focused. Wallet, transactions, dunning, invoices, coupons, and revenue dashboards.',
  },
  SUPPORT: {
    nav: ['overview', 'customers', 'support', 'licenses', 'machines', 'audit'],
    landing: 'support',
    canMutate: true,
    description: 'Support-focused. Customer impersonation, ticket inbox, license extensions. Read-only on billing.',
  },
  READONLY: {
    nav: ['overview', 'revenue', 'intelligence', 'licenses', 'audit', 'usage'],
    landing: 'overview',
    canMutate: false,
    description: 'Read-only dashboards + audit. Cannot issue licenses, lock machines, or modify any data.',
  },
  DEVELOPER: {
    nav: ['overview', 'licenses', 'machines', 'audit', 'enterprise', 'settings'],
    landing: 'enterprise',
    canMutate: true,
    description: 'Developer-focused. SDK builds, API keys, webhooks, and entitlements. No customer PII.',
  },
};

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'rbac:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const role = (url.searchParams.get('role') ?? 'OWNER').toUpperCase();

  const view = ROLE_VIEWS[role];
  if (!view) return apiSuccess({ error: 'Unknown role' }, { requestId });

  return apiSuccess({ role, ...view, allRoles: Object.keys(ROLE_VIEWS) }, { requestId });
}
