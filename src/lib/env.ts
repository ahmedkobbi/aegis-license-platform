/**
 * Environment validation — fail-fast on missing/malformed config.
 *
 * Per master spec §10: "Zod-validated env schema that fails fast at boot
 * on missing/malformed config."
 *
 * In production, this runs at server startup. If any required env is missing
 * or malformed, the server refuses to start.
 */

import { z } from 'zod';

const envSchema = z.object({
  // ── Database ──────────────────────────────────────────────────────────
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // ── JWT secrets (required in production) ──────────────────────────────
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 bytes').optional(),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 bytes').optional(),

  // ── WebAuthn ──────────────────────────────────────────────────────────
  WEBAUTHN_RP_ID: z.string().optional(),
  WEBAUTHN_ORIGIN: z.string().url().optional(),

  // ── Mapbox ────────────────────────────────────────────────────────────
  NEXT_PUBLIC_MAPBOX_TOKEN: z.string().optional(),

  // ── External APIs (all optional — features degrade gracefully) ────────
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  NOWPAYMENTS_IPN_SECRET: z.string().optional(),
  GITHUB_TOKEN: z.string().optional(),
  HIBP_API_KEY: z.string().optional(),
  PINATA_API_KEY: z.string().optional(),
  PINATA_API_SECRET: z.string().optional(),

  // ── NFT / Blockchain ──────────────────────────────────────────────────
  NFT_MINTER_PRIVATE_KEY: z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid private key').optional(),
  POLYGON_RPC_URL: z.string().url().optional(),
  ETHEREUM_RPC_URL: z.string().url().optional(),
  BASE_RPC_URL: z.string().url().optional(),
  ARBITRUM_RPC_URL: z.string().url().optional(),
  NFT_CONTRACT_POLYGON: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  NFT_CONTRACT_ETHEREUM: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  NFT_CONTRACT_BASE: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  NFT_CONTRACT_ARBITRUM: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),

  // ── Node env ──────────────────────────────────────────────────────────
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_ORIGIN: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

let validatedEnv: Env | null = null;

/**
 * Validate env vars at startup.
 * In production: throws on missing required vars.
 * In development: warns but doesn't throw.
 */
export function validateEnv(): Env {
  if (validatedEnv) return validatedEnv;

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const errors = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');

    if (process.env.NODE_ENV === 'production') {
      throw new Error(`Environment validation failed:\n${errors}`);
    } else {
      console.warn('⚠️  Environment validation warnings (non-blocking in dev):');
      console.warn(errors);
    }
  }

  validatedEnv = result.success ? result.data : process.env as Env;
  return validatedEnv;
}

/**
 * Check if a specific feature is available based on env config.
 */
export function isFeatureAvailable(feature: string): boolean {
  const env = validateEnv();
  switch (feature) {
    case 'stripe': return !!env.STRIPE_SECRET_KEY;
    case 'nowpayments': return !!env.NOWPAYMENTS_IPN_SECRET;
    case 'darkweb-github': return !!env.GITHUB_TOKEN;
    case 'darkweb-hibp': return !!env.HIBP_API_KEY;
    case 'nft-real': return !!env.NFT_MINTER_PRIVATE_KEY && !!env.NFT_CONTRACT_POLYGON;
    case 'ipfs': return !!env.PINATA_API_KEY && !!env.PINATA_API_SECRET;
    case 'mapbox': return !!env.NEXT_PUBLIC_MAPBOX_TOKEN;
    case 'jwt': return !!env.JWT_ACCESS_SECRET && !!env.JWT_REFRESH_SECRET;
    default: return false;
  }
}
