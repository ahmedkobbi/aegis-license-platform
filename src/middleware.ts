import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Locale middleware — per master spec §8.13:
 *   "next-intl's [locale] segment — /en/..., /fr/..., /ar/..., /ru/..., /zh-Hans/..."
 *
 * In the full monorepo (apps/admin/ and apps/portal/ as separate Next.js apps),
 * this middleware would use next-intl's createMiddleware to:
 *   1. Negotiate locale from Accept-Language on first visit
 *   2. Read the stored user locale preference on subsequent visits
 *   3. Rewrite URLs to include the [locale] prefix
 *
 * In this single-app demo (where admin + portal share one Next.js app),
 * locale is handled client-side via the LocaleProvider (React context +
 * localStorage + <html dir="rtl">). This middleware is a SAFE PASS-THROUGH
 * that doesn't break any routes.
 *
 * To enable full [locale] URL routing in production:
 *   1. Move src/app/page.tsx → src/app/[locale]/page.tsx
 *   2. Move src/app/layout.tsx → src/app/[locale]/layout.tsx
 *   3. Uncomment the next-intl middleware below
 *   4. Add `import createMiddleware from 'next-intl/middleware'`
 */

// SAFELY DISABLED — the next-intl createMiddleware would rewrite URLs
// to /[locale]/... but there's no [locale] segment in this demo app.
// Enabling it would 404 every route. Locale is handled client-side instead.
//
// export { default } from 'next-intl/middleware';
// export const config = { matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'] };

export function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
