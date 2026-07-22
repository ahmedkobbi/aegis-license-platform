import { z } from 'zod';

/**
 * Zod-validated environment schema — fails fast on missing/malformed config at boot.
 * Per master spec §10: "env schema validated with Zod at boot (fail fast on
 * missing/malformed config); production secrets in a real secrets manager."
 */

const envSchema = z.object({
  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Auth
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be ≥32 chars'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be ≥32 chars'),
  ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_SEC: z.coerce.number().int().positive().default(2_592_000),

  // Argon2id tuning
  ARGON2_MEMORY_KIB: z.coerce.number().int().positive().default(19_456),
  ARGON2_TIME_COST: z.coerce.number().int().positive().default(2),
  ARGON2_PARALLELISM: z.coerce.number().int().positive().default(1),

  // TOTP secret encryption (envelope encryption key — 32-byte hex)
  TOTP_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, 'TOTP_ENCRYPTION_KEY must be 32-byte hex'),

  // License signing (Ed25519) — in prod, the private key lives in KMS/Vault.
  // For this demo we generate a deterministic keypair from a seed.
  AEGIS_SIGNING_SEED: z.string().regex(/^[0-9a-f]{64}$/i, 'AEGIS_SIGNING_SEED must be 32-byte hex').optional(),

  // Stripe
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_API_VERSION: z.string().default('2026-06-24'),

  // NOWPayments
  NOWPAYMENTS_API_KEY: z.string().optional(),
  NOWPAYMENTS_IPN_SECRET: z.string().optional(),
  NOWPAYMENTS_SWEEP_TO_TREASURY: z.coerce.boolean().default(true),

  // Email
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().default('no-reply@aegis-demo.io'),
  SUPPORT_EMAIL: z.string().email().default('support@aegis-demo.io'),

  // App
  APP_ORIGIN: z.string().url().default('https://aegis-demo.io'),
  API_ORIGIN: z.string().url().default('https://api.aegis-demo.io'),
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),

  // Observability
  SENTRY_DSN: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

/**
 * Parse + validate the environment. Cached after first call.
 * Throws a clear error listing every missing/malformed variable.
 */
export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${issues}`);
  }
  cachedEnv = result.data;
  return cachedEnv;
}

/**
 * In the demo environment we don't have real env vars set. This helper
 * returns a dev-safe env with generated secrets so the API routes work
 * out of the box. In production, call getEnv() directly.
 */
export function getDevEnv(): Env {
  if (cachedEnv) return cachedEnv;
  // Deterministic dev seed — same keypair across restarts so certificates verify.
  const seed = 'aegis_demo_seed_0000000000000000000000000000000000000000000000000000000000';
  const hex = Array.from(seed.slice(0, 32), (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '0'.repeat(0);
  const env: Env = {
    DATABASE_URL: 'file:./dev.db',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    JWT_REFRESH_SECRET: 'b'.repeat(64),
    ACCESS_TOKEN_TTL_SEC: 900,
    REFRESH_TOKEN_TTL_SEC: 2_592_000,
    ARGON2_MEMORY_KIB: 19_456,
    ARGON2_TIME_COST: 2,
    ARGON2_PARALLELISM: 1,
    TOTP_ENCRYPTION_KEY: 'c'.repeat(64),
    AEGIS_SIGNING_SEED: hex.padEnd(64, '0'),
    STRIPE_API_VERSION: '2026-06-24',
    NOWPAYMENTS_SWEEP_TO_TREASURY: true,
    EMAIL_FROM: 'no-reply@aegis-demo.io',
    SUPPORT_EMAIL: 'support@aegis-demo.io',
    APP_ORIGIN: 'http://localhost:3000',
    API_ORIGIN: 'http://localhost:3000',
    NODE_ENV: 'development',
  };
  cachedEnv = env;
  return env;
}
