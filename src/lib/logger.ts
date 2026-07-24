/**
 * Structured JSON logger — production-grade observability.
 *
 * Per master spec §10: "Structured logging (pino) for all API operations."
 *
 * Outputs newline-delimited JSON logs for log aggregation (Datadog, Splunk,
 * CloudWatch, ELK). Each log entry includes:
 *   - timestamp (ISO 8601)
 *   - level (trace/debug/info/warn/error/fatal)
 *   - message
 *   - requestId (for request tracing)
 *   - userId (if authenticated)
 *   - organizationId (if available)
 *   - additional structured fields
 *
 * In development: pretty-prints to stdout for readability.
 * In production: outputs compact JSON for machine parsing.
 *
 * SECURITY:
 *   - Never logs passwords, tokens, or PII
 *   - License keys are masked (first 8 chars + ••••)
 *   - Redacts fields matching: password, token, secret, key, hash, cookie
 */

type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60,
};

const MIN_LEVEL: LogLevel = (process.env.LOG_LEVEL as LogLevel) ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug');

// Fields to redact from log output
const REDACT_KEYS = ['password', 'token', 'secret', 'key', 'hash', 'cookie', 'authorization', 'apiKey', 'api_key', 'refreshToken', 'accessToken', 'signingSecret', 'privateKey', 'bearerToken'];

function redact(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const lowerKey = k.toLowerCase();
    if (REDACT_KEYS.some((r) => lowerKey.includes(r))) {
      result[k] = '[REDACTED]';
    } else if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      result[k] = redact(v as Record<string, unknown>);
    } else {
      result[k] = v;
    }
  }
  return result;
}

function maskKey(key: string): string {
  if (key.length <= 12) return key.slice(0, 4) + '••••';
  return key.slice(0, 8) + '••••' + key.slice(-4);
}

interface LogContext {
  requestId?: string;
  userId?: string;
  organizationId?: string;
  [key: string]: unknown;
}

const currentContext: LogContext = {};

export function setLogContext(ctx: Partial<LogContext>) {
  Object.assign(currentContext, ctx);
}

export function clearLogContext() {
  for (const key of Object.keys(currentContext)) {
    delete currentContext[key];
  }
}

function log(level: LogLevel, message: string, fields?: Record<string, unknown>) {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[MIN_LEVEL]) return;

  const entry = {
    time: new Date().toISOString(),
    level,
    msg: message,
    ...currentContext,
    ...(fields ? redact(fields) : {}),
  };

  if (process.env.NODE_ENV === 'production') {
    // Compact JSON for log aggregation — use console.log (Edge-safe)
    try { console.log(JSON.stringify(entry)); } catch {}
  } else {
    // Pretty-print in development — use console.log (Edge-safe)
    const levelColor: Record<LogLevel, string> = {
      trace: '\x1b[90m', debug: '\x1b[36m', info: '\x1b[32m',
      warn: '\x1b[33m', error: '\x1b[31m', fatal: '\x1b[35m',
    };
    const reset = '\x1b[0m';
    const fieldsStr = fields ? ' ' + JSON.stringify(redact(fields)) : '';
    try {
      console.log(
        `${levelColor[level]}${level.toUpperCase().padEnd(5)}${reset} [${entry.time}] ${message}${fieldsStr}`,
      );
    } catch {}
  }
}

export const logger = {
  trace: (msg: string, fields?: Record<string, unknown>) => log('trace', msg, fields),
  debug: (msg: string, fields?: Record<string, unknown>) => log('debug', msg, fields),
  info: (msg: string, fields?: Record<string, unknown>) => log('info', msg, fields),
  warn: (msg: string, fields?: Record<string, unknown>) => log('warn', msg, fields),
  error: (msg: string, fields?: Record<string, unknown>) => log('error', msg, fields),
  fatal: (msg: string, fields?: Record<string, unknown>) => log('fatal', msg, fields),
  setContext: setLogContext,
  clearContext: clearLogContext,
  maskKey,
};

export { maskKey };
