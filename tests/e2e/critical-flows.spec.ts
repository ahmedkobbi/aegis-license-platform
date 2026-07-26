import { test, expect, type APIRequestContext, type APIResponse } from '@playwright/test';

/**
 * E2E tests for authentication + authorization boundaries.
 *
 * AUTH STRATEGY:
 *   We login once per role at module load, extract the cookie jar +
 *   CSRF token, and reuse them across all tests. This avoids hitting
 *   the login rate limit (10/min per IP) and makes tests fast.
 *
 *   Playwright's `request` fixture creates a fresh context per test,
 *   but we can set cookies on it via `request.storageState()` or by
 *   passing headers manually. We use the latter for simplicity.
 *
 * SECURITY BOUNDARIES TESTED:
 *   1. Owner login → admin dashboard accessible
 *   2. Customer login → portal accessible, admin blocked (403)
 *   3. Scope enforcement: customer gets 403 on admin endpoints
 *   4. Portal data scoping: customer only sees their own data
 *   5. Profile module: customer can change name but not email
 *   6. Password change requires current password
 *   7. Audit log export works (CSV + JSON)
 *   8. CSRF protection on mutations
 *   9. Unauthenticated access → 401
 *  10. Token refresh
 *  11. Portal actions (ticket submission)
 */

const OWNER = { email: 'owner@aegis-demo.io', password: 'AegisOwner!2026' };
const CUSTOMER = { email: 'amelia.tan@studio-nine.co', password: 'AegisCustomer!2026' };
const ADMIN = { email: 'admin@aegis-demo.io', password: 'AegisAdmin!2026' };

// Shared auth state — populated once per role.
interface AuthState {
  cookies: string;
  csrf: string;
}
let ownerAuth: AuthState | null = null;
let customerAuth: AuthState | null = null;
let adminAuth: AuthState | null = null;

// Login once + extract cookies + CSRF token from Set-Cookie headers.
async function loginOnce(request: APIRequestContext, creds: { email: string; password: string }): Promise<AuthState> {
  const res = await request.post('/api/bff/auth/login', {
    data: { email: creds.email, password: creds.password, remember: true },
  });
  if (!res.ok()) throw new Error(`Login failed for ${creds.email}: ${res.status()}`);
  const json = await res.json();
  if (json.status !== 'ok') throw new Error(`Login failed for ${creds.email}: ${JSON.stringify(json)}`);

  // Extract cookies from the response headers. Playwright's headersArray()
  // returns [{name, value}] — we filter for set-cookie.
  const headers = await res.headersArray();
  const setCookies = headers
    .filter((h) => h.name.toLowerCase() === 'set-cookie')
    .map((h) => h.value);

  // Build the cookie string for subsequent requests (name=value pairs only).
  const cookiePairs: string[] = [];
  let csrf = '';
  for (const sc of setCookies) {
    const pair = sc.split(';')[0].trim(); // e.g. "aegis_access_token=eyJ..."
    cookiePairs.push(pair);
    if (pair.startsWith('csrf-token=')) {
      csrf = pair.split('=')[1] ?? '';
    }
  }

  return { cookies: cookiePairs.join('; '), csrf };
}

// Helper: make an authenticated request with shared cookies.
async function authedGet(request: APIRequestContext, auth: AuthState, url: string): Promise<APIResponse> {
  return request.get(url, { headers: { cookie: auth.cookies } });
}

async function authedPost(request: APIRequestContext, auth: AuthState, url: string, data?: unknown): Promise<APIResponse> {
  return request.post(url, {
    headers: { cookie: auth.cookies, 'x-csrf-token': auth.csrf, 'content-type': 'application/json' },
    data: data ?? {},
  });
}

async function authedPatch(request: APIRequestContext, auth: AuthState, url: string, data?: unknown): Promise<APIResponse> {
  return request.patch(url, {
    headers: { cookie: auth.cookies, 'x-csrf-token': auth.csrf, 'content-type': 'application/json' },
    data: data ?? {},
  });
}

// ── Setup: login once per role ──────────────────────────────────────────
// Serial mode: run all tests in one worker so beforeAll runs once.
// Without this, parallel workers each run beforeAll (3 logins each),
// hitting the 10/min login rate limit.

test.describe.serial('Auth + scope E2E', () => {
  test.beforeAll(async ({ request }) => {
    ownerAuth = await loginOnce(request, OWNER);
    customerAuth = await loginOnce(request, CUSTOMER);
    adminAuth = await loginOnce(request, ADMIN);
  });

// ── 1. Owner authentication ─────────────────────────────────────────────

test.describe('Owner authentication', () => {
  test('owner can GET /api/v1/overview', async ({ request }) => {
    const res = await authedGet(request, ownerAuth!, '/api/v1/overview');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.kpis).toBeDefined();
  });

  test('owner can GET /api/v1/audit', async ({ request }) => {
    const res = await authedGet(request, ownerAuth!, '/api/v1/audit?limit=5');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.logs).toBeInstanceOf(Array);
  });

  test('owner can GET /api/v1/profile', async ({ request }) => {
    const res = await authedGet(request, ownerAuth!, '/api/v1/profile');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.actor).toBe('staff');
    expect(body.data.user.role).toBe('OWNER');
    expect(body.data.permissions.canEditEmail).toBe(true);
  });
});

// ── 2. Customer scope enforcement ───────────────────────────────────────

test.describe('Customer scope enforcement', () => {
  test('customer can GET /api/v1/portal/dashboard', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/portal/dashboard');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.customer.email).toBe(CUSTOMER.email);
    expect(body.data.customer.id).toBe('cus_001');
  });

  test('customer gets 403 on /api/v1/overview', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/overview');
    expect(res.status()).toBe(403);
  });

  test('customer gets 403 on /api/v1/customers', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/customers');
    expect(res.status()).toBe(403);
  });

  test('customer gets 403 on /api/v1/licenses', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/licenses');
    expect(res.status()).toBe(403);
  });

  test('customer gets 403 on /api/v1/audit', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/audit');
    expect(res.status()).toBe(403);
  });

  test('customer gets 403 on /api/v1/wallet/balance', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/wallet/balance');
    expect(res.status()).toBe(403);
  });

  test('owner gets 403 on /api/v1/portal/dashboard (not CUSTOMER role)', async ({ request }) => {
    const res = await authedGet(request, ownerAuth!, '/api/v1/portal/dashboard');
    expect(res.status()).toBe(403);
  });
});

// ── 3. Portal data scoping ──────────────────────────────────────────────

test.describe('Portal data scoping', () => {
  test('customer sees their own licenses', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/portal/licenses');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.licenses.length).toBeGreaterThan(0);
  });

  test('customer sees their own transactions', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/portal/wallet/transactions');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.wallet).toBeDefined();
    expect(body.data.transactions).toBeInstanceOf(Array);
  });

  test('customer sees their own tickets', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/portal/support/tickets');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.tickets).toBeInstanceOf(Array);
  });
});

// ── 4. Profile module permissions ───────────────────────────────────────

test.describe('Profile module permissions', () => {
  test('customer profile shows canEditEmail=false', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/profile');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.actor).toBe('customer');
    expect(body.data.permissions.canEditName).toBe(true);
    expect(body.data.permissions.canEditEmail).toBe(false);
  });

  test('customer PATCH /profile with email — email silently dropped', async ({ request }) => {
    const res = await authedPatch(request, customerAuth!, '/api/v1/profile', {
      name: 'Amelia Tan (E2E)',
      email: 'hacker@evil.com',
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.updated).toBe(true);
    expect(body.data.fields).toEqual(['name']);

    // Verify email wasn't changed
    const profileRes = await authedGet(request, customerAuth!, '/api/v1/profile');
    const profile = await profileRes.json();
    expect(profile.data.customer.email).toBe(CUSTOMER.email);

    // Revert
    await authedPatch(request, customerAuth!, '/api/v1/profile', { name: 'Amelia Tan' });
  });

  test('customer can change password with correct current', async ({ request }) => {
    const res = await authedPost(request, customerAuth!, '/api/v1/profile/password', {
      currentPassword: CUSTOMER.password,
      newPassword: CUSTOMER.password + '-E2E',
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.changed).toBe(true);

    // Revert
    await authedPost(request, customerAuth!, '/api/v1/profile/password', {
      currentPassword: CUSTOMER.password + '-E2E',
      newPassword: CUSTOMER.password,
    });
  });

  test('customer cannot change password with wrong current', async ({ request }) => {
    const res = await authedPost(request, customerAuth!, '/api/v1/profile/password', {
      currentPassword: 'wrong-password',
      newPassword: 'AegisCustomer!2026-NEW',
    });
    expect(res.status()).toBe(401);
  });
});

// ── 5. CSRF protection ──────────────────────────────────────────────────

test.describe('CSRF protection', () => {
  test('mutation without CSRF token → 403', async ({ request }) => {
    const res = await request.patch('/api/v1/profile', {
      headers: { cookie: ownerAuth!.cookies, 'content-type': 'application/json' },
      data: { name: 'Test' },
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe('CSRF_TOKEN_INVALID');
  });
});

// ── 6. Admin-only email change ──────────────────────────────────────────

test.describe('Admin role enforcement', () => {
  test('admin (non-owner) gets 403 on customer email change', async ({ request }) => {
    const res = await authedPatch(request, adminAuth!, '/api/v1/admin/customers/cus_002/email', {
      email: 'test@example.com',
    });
    expect(res.status()).toBe(403);
  });
});

// ── 7. Audit log export ─────────────────────────────────────────────────

test.describe('Audit log export', () => {
  test('owner can export as CSV', async ({ request }) => {
    const res = await authedGet(request, ownerAuth!, '/api/v1/audit/export?format=csv');
    expect(res.ok()).toBeTruthy();
    expect(res.headers()['content-type']).toContain('text/csv');
    const text = await res.text();
    expect(text).toContain('id,createdAt,action');
  });

  test('owner can export as JSON', async ({ request }) => {
    const res = await authedGet(request, ownerAuth!, '/api/v1/audit/export?format=json');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.exportedBy).toBe(OWNER.email);
    expect(body.rows).toBeInstanceOf(Array);
  });

  test('customer gets 403 on audit export', async ({ request }) => {
    const res = await authedGet(request, customerAuth!, '/api/v1/audit/export?format=csv');
    expect(res.status()).toBe(403);
  });
});

// ── 8. Unauthenticated access ───────────────────────────────────────────

test.describe('Unauthenticated access', () => {
  test('no auth → 401 on /api/v1/overview', async ({ request }) => {
    const res = await request.get('/api/v1/overview');
    expect(res.status()).toBe(401);
  });

  test('no auth → 401 on /api/v1/portal/dashboard', async ({ request }) => {
    const res = await request.get('/api/v1/portal/dashboard');
    expect(res.status()).toBe(401);
  });

  test('no auth → 401 on /api/v1/profile', async ({ request }) => {
    const res = await request.get('/api/v1/profile');
    expect(res.status()).toBe(401);
  });
});

// ── 9. Token refresh ────────────────────────────────────────────────────

test.describe('Token refresh', () => {
  test('BFF refresh works with cookie', async ({ request }) => {
    const res = await request.post('/api/bff/auth/refresh', {
      headers: { cookie: ownerAuth!.cookies },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.user.email).toBe(OWNER.email);
  });
});

// ── 10. Portal actions ──────────────────────────────────────────────────

test.describe('Portal actions', () => {
  test('customer can submit a support ticket', async ({ request }) => {
    const res = await authedPost(request, customerAuth!, '/api/v1/portal/support/tickets', {
      subject: 'E2E test ticket',
      body: 'This ticket was created by the E2E test suite.',
      priority: 'LOW',
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.data.ticket.subject).toBe('E2E test ticket');
    expect(body.data.ticket.status).toBe('OPEN');
  });
});

}); // close serial describe
