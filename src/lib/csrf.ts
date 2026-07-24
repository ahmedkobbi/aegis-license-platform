/**
 * Frontend CSRF token helper.
 *
 * Reads the csrf-token cookie (set by the BFF on login) and provides
 * it as a header for all mutating requests.
 *
 * Usage:
 *   import { getCsrfHeaders } from '@/lib/csrf';
 *   fetch('/api/v1/licenses', { method: 'POST', headers: { ...getCsrfHeaders(), 'content-type': 'application/json' }, ... })
 */

export function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]+)/);
  return match?.[1] ?? null;
}

export function getCsrfHeaders(): Record<string, string> {
  const token = getCsrfToken();
  return token ? { 'x-csrf-token': token } : {};
}
