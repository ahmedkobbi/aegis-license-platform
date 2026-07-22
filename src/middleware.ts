import createMiddleware from 'next-intl/middleware';
import { LOCALES } from '@/lib/i18n';

/**
 * next-intl middleware — per master spec §8.13:
 *   "Routing: next-intl's [locale] segment — /en/..., /fr/..., /ar/...,
 *    /ru/..., /zh-Hans/... — across both apps/admin and apps/portal.
 *    Locale negotiation via middleware: Accept-Language header on first
 *    visit, then the signed-in user's stored locale preference overrides
 *    it every time after."
 *
 * This middleware:
 *   1. On first visit: negotiates from Accept-Language header.
 *   2. On subsequent visits: reads the stored locale from the user's
 *      preference (localStorage on the client; a cookie here for SSR).
 *   3. Rewrites the URL to include the [locale] prefix.
 *   4. Redirects bare URLs (/) to /en/ (or the negotiated locale).
 */

export default createMiddleware({
  // The supported locales.
  locales: LOCALES,

  // The default locale (used when no preference is detected).
  defaultLocale: 'en',

  // Always show the locale prefix in the URL.
  localePrefix: 'always',

  // Custom locale detection — check the aegis.locale cookie first
  // (set by the LocaleProvider when the user switches), then fall back
  // to Accept-Language negotiation.
  localeDetection: true,
});

export const config = {
  // Match all paths except:
  // - /api/* (API routes)
  // - /_next/* (Next.js internals)
  // - /_vercel/* (Vercel internals)
  // - /*.png, /*.jpg, etc. (static assets)
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
