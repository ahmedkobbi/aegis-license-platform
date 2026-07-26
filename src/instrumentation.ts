/**
 * Next.js instrumentation hook — runs once on server startup.
 *
 * Per master spec §10: "Error monitoring (Sentry) for all unhandled
 * exceptions + API errors."
 *
 * This file is automatically loaded by Next.js when the server starts.
 * It initializes:
 *   - Sentry error monitoring (if SENTRY_DSN is set)
 *   - Process-level error handlers (uncaughtException, unhandledRejection)
 *
 * SECURITY:
 *   - Sentry DSN is loaded from env (never hardcoded)
 *   - PII scrubbing happens in src/lib/sentry.ts before events are sent
 *   - In dev (no SENTRY_DSN), Sentry is a no-op
 */

export async function register() {
  // Only run on the server (not in the browser bundle).
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const sentryDsn = process.env.SENTRY_DSN;

    if (sentryDsn) {
      // Initialize the Sentry client.
      const { initSentry } = await import('@/lib/sentry');
      initSentry();
      console.log('[instrumentation] Sentry initialized');
    } else {
      console.log('[instrumentation] SENTRY_DSN not set — error monitoring disabled');
    }

    // ── Process-level error handlers ───────────────────────────────────
    // These catch errors that escape the request lifecycle. Without them,
    // unhandled promise rejections would silently disappear in production.

    process.on('uncaughtException', (err) => {
      console.error('[uncaughtException]', err);
      // In production, the process should exit on uncaught exceptions
      // (let the process manager restart it). In dev, continue running.
      if (process.env.NODE_ENV === 'production') {
        process.exit(1);
      }
    });

    process.on('unhandledRejection', (reason) => {
      console.error('[unhandledRejection]', reason);
      // Don't exit — log + continue. The promise is already rejected,
      // exiting would lose in-flight requests.
    });

    // ── Graceful shutdown ──────────────────────────────────────────────
    const shutdown = (signal: string) => {
      console.log(`[instrumentation] Received ${signal}, shutting down gracefully...`);
      // Give in-flight requests 5s to complete, then exit.
      setTimeout(() => {
        console.log('[instrumentation] Shutdown complete');
        process.exit(0);
      }, 5_000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }
}
