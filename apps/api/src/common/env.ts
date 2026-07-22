import { z } from 'zod';

/**
 * Zod-validated environment schema — fails fast on missing/malformed config
 * at boot. Per master spec §10: "env schema validated with Zod at boot
 * (fail fast on missing/malformed config); production secrets in a real
 * secrets manager (Doppler / AWS Secrets Manager / Vault), not .env files."
 */

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis / Valkey
  REDIS_URL: z.string().default('redis://localhost:6379'),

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
  AEGIS_SIGNING_SEED: z.string().regex(/^[0-9a-f]{64}$/i).optional(),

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

  // CORS
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  // Cookie
  COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET must be ≥32 chars'),

  // Observability
  SENTRY_DSN: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),

  // WebAuthn
  WEBAUTHN_RP_ID: z.string().default('localhost'),
  WEBAUTHN_RP_NAME: z.string().default('Aegis'),
  WEBAUTHN_ORIGIN: z.string().url().default('http://localhost:3000'),
});

export type Env = z.infer<typeof envSchema>;
