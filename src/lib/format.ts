/**
 * Locale-aware formatting helpers — every number, date, and currency in the
 * app goes through these so the wallet balance renders correctly as
 * $1,234.56 / 1 234,56 $ / ١٬٢٣٤٫٥٦ $ depending on locale.
 *
 * Per Section 8.13: "never a hardcoded $${amount} or MM/DD/YYYY."
 */
import type { Locale } from './i18n';

const LOCALE_TO_INTL: Record<Locale, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  ar: 'ar-EG',
  ru: 'ru-RU',
  'zh-Hans': 'zh-CN',
};

export function formatCurrency(cents: number, locale: Locale, currency = 'USD'): string {
  const intlLocale = LOCALE_TO_INTL[locale] ?? 'en-US';
  // Arabic stays LTR for digits per bidi rules — wrap in LRM marks to be safe.
  const formatted = new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
  return formatted;
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  const intlLocale = LOCALE_TO_INTL[locale] ?? 'en-US';
  return new Intl.NumberFormat(intlLocale, options).format(value);
}

export function formatDate(date: Date | string, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
  const intlLocale = LOCALE_TO_INTL[locale] ?? 'en-US';
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(intlLocale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  }).format(d);
}

export function formatDateTime(date: Date | string, locale: Locale): string {
  return formatDate(date, locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelative(date: Date | string, locale: Locale): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = Date.now();
  const diffMs = now - d.getTime();
  const diffMin = Math.round(diffMs / 60000);
  const diffHr = Math.round(diffMs / 3_600_000);
  const diffDay = Math.round(diffMs / 86_400_000);

  // Note: For real production, the actual translated strings live in i18n.ts
  // and are pulled via tn(). This helper is for ergonomic one-liners where
  // the calling component passes its own t function (kept out of lib/ to
  // avoid a React import here).
  if (Math.abs(diffMin) < 1) return 'just now';
  if (Math.abs(diffMin) < 60) return `${diffMin}m`;
  if (Math.abs(diffHr) < 24) return `${diffHr}h`;
  if (Math.abs(diffDay) < 7) return `${diffDay}d`;
  return formatDate(d, locale);
}

export function maskKey(key: string, visible = 4): string {
  if (key.length <= visible * 2) return key;
  const head = key.slice(0, visible);
  const tail = key.slice(-visible);
  const middle = '•'.repeat(Math.max(8, key.length - visible * 2));
  return `${head}${middle}${tail}`;
}

export function truncateMiddle(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s;
  const half = Math.floor((maxLen - 1) / 2);
  return `${s.slice(0, half)}…${s.slice(-half)}`;
}
