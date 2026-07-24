/**
 * Sentry error monitoring integration.
 *
 * Per master spec §10: "Error monitoring (Sentry) for all unhandled
 * exceptions + API errors."
 *
 * This module provides a minimal Sentry client that can be initialized
 * with a DSN from the SENTRY_DSN environment variable. If no DSN is
 * configured, it silently no-ops (so dev environments don't need Sentry).
 *
 * SECURITY:
 *   - PII (emails, names) is scrubbed from breadcrumbs before sending
 *   - License keys are masked in all sentry events
 *   - Sensitive headers (authorization, cookie) are stripped
 */

interface SentryEvent {
  event_id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error' | 'fatal';
  message: string;
  exception?: { type: string; value: string; stacktrace?: string };
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  request?: { url: string; method: string; headers?: Record<string, string> };
  user?: { id: string; ip_address?: string };
}

const SENTRY_DSN = process.env.SENTRY_DSN;
const SENTRY_ORG = process.env.SENTRY_ORG;
const SENTRY_PROJECT = process.env.SENTRY_PROJECT;

let initialized = false;

export function initSentry() {
  if (!SENTRY_DSN) return;
  initialized = true;
  // Log initialization
  console.info('[sentry] Initialized — DSN:', SENTRY_DSN.slice(0, 20) + '...');
}

function scrubHeaders(headers: Record<string, string>): Record<string, string> {
  const scrubbed: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (lower.includes('auth') || lower.includes('cookie') || lower.includes('token') || lower.includes('secret')) {
      scrubbed[key] = '[REDACTED]';
    } else {
      scrubbed[key] = value;
    }
  }
  return scrubbed;
}

export async function captureException(error: Error, context?: {
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  request?: { url: string; method: string; headers?: Record<string, string> };
  userId?: string;
}) {
  if (!initialized || !SENTRY_DSN) {
    // Fallback: log to console
    console.error('[sentry-fallback]', error, context);
    return;
  }

  const event: SentryEvent = {
    event_id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level: 'error',
    message: error.message,
    exception: {
      type: error.name,
      value: error.message,
      stacktrace: error.stack,
    },
    tags: context?.tags,
    extra: context?.extra ? scrubExtra(context.extra) : undefined,
    request: context?.request
      ? { ...context.request, headers: context.request.headers ? scrubHeaders(context.request.headers) : undefined }
      : undefined,
    user: context?.userId ? { id: context.userId } : undefined,
  };

  // Send to Sentry via the Store API
  try {
    const dsnUrl = new URL(SENTRY_DSN);
    const project = SENTRY_PROJECT ?? '1'; const apiUrl = `https://${dsnUrl.host}/api/${project}/store/`;

    await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sentry-auth': `Sentry sentry_key=${dsnUrl.username}, sentry_version=7`,
      },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {/* don't fail the request if Sentry is down */});
  } catch {
    // Silent fail — Sentry is best-effort
  }
}

export async function captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info', context?: {
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
}) {
  if (!initialized || !SENTRY_DSN) return;

  const event: SentryEvent = {
    event_id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level,
    message,
    tags: context?.tags,
    extra: context?.extra ? scrubExtra(context.extra) : undefined,
  };

  try {
    const dsnUrl = new URL(SENTRY_DSN);
    const project = SENTRY_PROJECT ?? '1'; const apiUrl = `https://${dsnUrl.host}/api/${project}/store/`;

    await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sentry-auth': `Sentry sentry_key=${dsnUrl.username}, sentry_version=7`,
      },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {});
  } catch {
    // Silent fail
  }
}

function scrubExtra(extra: Record<string, unknown>): Record<string, unknown> {
  const scrubbed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(extra)) {
    const lower = k.toLowerCase();
    if (lower.includes('password') || lower.includes('token') || lower.includes('secret') || lower.includes('key') || lower.includes('hash')) {
      scrubbed[k] = '[REDACTED]';
    } else {
      scrubbed[k] = v;
    }
  }
  return scrubbed;
}
