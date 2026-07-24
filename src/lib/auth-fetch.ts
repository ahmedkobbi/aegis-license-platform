/**
 * Authenticated fetch wrapper — automatic JWT refresh on 401.
 *
 * Per master spec §6: "Thin BFF pattern: Next.js Route Handlers proxy
 * credentials to the NestJS /auth endpoints and set httpOnly cookies."
 *
 * This module wraps the native fetch() to:
 *   1. Attach the CSRF token header on mutating requests
 *   2. On 401 response: automatically call /api/bff/auth/refresh
 *   3. If refresh succeeds: retry the original request
 *   4. If refresh fails: redirect to /login
 *
 * This prevents the "silent 401" problem where the app breaks after 15
 * minutes when the access token expires.
 *
 * Usage:
 *   import { authedFetch } from '@/lib/auth-fetch';
 *   const res = await authedFetch('/api/v1/licenses', { method: 'POST', body: ... });
 */

let isRefreshing = false;
let refreshPromise: Promise<boolean> | null = null;

/**
 * Attempt to refresh the access token via the BFF.
 * Returns true if refresh succeeded, false if user must re-login.
 */
async function tryRefresh(): Promise<boolean> {
  if (isRefreshing && refreshPromise) {
    // Another tab/request is already refreshing — wait for it
    return refreshPromise;
  }

  isRefreshing = true;
  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: getRefreshToken() }),
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Get the refresh token from cookies (it's httpOnly, so JS can't read it).
 * We send the request anyway — the BFF reads the cookie automatically.
 */
function getRefreshToken(): string {
  // The refresh token is in an httpOnly cookie — we can't read it from JS.
  // But the BFF endpoint reads it from the cookie automatically.
  // We pass an empty string here; the BFF uses the cookie.
  return '';
}

/**
 * Get the CSRF token from the non-httpOnly cookie.
 */
function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]+)/);
  return match?.[1] ?? null;
}

/**
 * The number of times we've retried after a 401.
 * Prevents infinite loops if refresh keeps succeeding but the endpoint keeps returning 401.
 */
const retryCount = new WeakMap<RequestInit, number>();

/**
 * Authenticated fetch — wraps native fetch with:
 *   - CSRF header on mutating requests
 *   - Auto-refresh on 401
 *   - Redirect to /login if refresh fails
 */
export async function authedFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const isMutating = method !== 'GET' && method !== 'HEAD';

  // Attach CSRF header on mutating requests
  const headers = new Headers(init?.headers);
  if (isMutating) {
    headers.set('content-type', 'application/json');
    const csrfToken = getCsrfToken();
    if (csrfToken) headers.set('x-csrf-token', csrfToken);
  }

  const response = await fetch(input, { ...init, headers });

  // If not 401, return as-is
  if (response.status !== 401) {
    return response;
  }

  // ── 401 — try to refresh the token ───────────────────────────────────
  const retries = retryCount.get(init ?? {}) ?? 0;
  if (retries >= 1) {
    // Already retried once — don't loop. Redirect to login.
    redirectToLogin();
    return response;
  }

  retryCount.set(init ?? {}, retries + 1);

  const refreshed = await tryRefresh();
  if (!refreshed) {
    redirectToLogin();
    return response;
  }

  // Refresh succeeded — retry the original request
  return fetch(input, { ...init, headers });
}

/**
 * Redirect to the login page.
 * Called when the refresh token is also expired.
 */
function redirectToLogin() {
  if (typeof window === 'undefined') return;

  // Don't redirect if already on the login page
  if (window.location.pathname === '/login' || window.location.pathname === '/') return;

  // Clear any stale state
  document.cookie.split(';').forEach((c) => {
    const name = c.split('=')[0]?.trim();
    if (name && (name.includes('aegis') || name === 'csrf-token')) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    }
  });

  // Redirect to login with a return URL
  const returnUrl = encodeURIComponent(window.location.pathname);
  window.location.href = `/login?return=${returnUrl}`;
}

/**
 * Check if the user is authenticated by calling /api/bff/auth/me.
 * Returns the user info or null.
 */
export async function checkAuth(): Promise<{ id: string; email: string; role: string } | null> {
  try {
    const res = await fetch('/api/bff/auth/me');
    if (!res.ok) return null;
    const json = await res.json();
    return json.authenticated ? json.user : null;
  } catch {
    return null;
  }
}
