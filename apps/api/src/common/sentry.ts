/**
 * Sentry initialization — per master spec §6:
 *   "Observability: ... Sentry (errors)"
 *
 * Sentry captures unhandled exceptions, performance issues, and
 * release health. It's initialized once at app bootstrap.
 */

import * as Sentry from '@sentry/node';

export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    // Sentry is optional — skip if not configured.
    return;
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    release: `aegis-api@${process.env.npm_package_version ?? '1.0.0'}`,

    // Performance monitoring — capture 20% of transactions.
    tracesSampleRate: 0.2,

    // Profiles — capture 10% of profiles.
    profilesSampleRate: 0.1,

    // Filter out health checks + static assets.
    ignoreTransactions: [
      '/api/health',
      '/api/ready',
    ],

    // Before-send hook — scrub PII from error contexts.
    beforeSend(event) {
      // Remove IP addresses from request contexts.
      if (event.request) {
        delete event.request.ip;
      }
      // Remove user emails from breadcrumbs.
      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map((b) => {
          if (b.data?.email) delete b.data.email;
          return b;
        });
      }
      return event;
    },
  });
}
