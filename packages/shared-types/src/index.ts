/**
 * @aegis/shared-types — Zod schemas shared across admin, API, portal, and SDK.
 *
 * Per master spec §5:
 *   "packages/shared-types/ — Zod schemas / DTOs shared across FE ↔ BE ↔ SDK"
 *
 * Per §6: "Shared Zod schemas live in packages/shared-types and validate
 * both client forms and API DTOs."
 *
 * These schemas are the single source of truth — the API validates requests
 * against them, the SDK validates responses, and the admin/portal forms
 * use them for client-side validation.
 */

import { z } from 'zod';

// ── License ────────────────────────────────────────────────────────────

export const LicenseStatusSchema = z.enum([
  'PENDING', 'ACTIVE', 'TRIAL', 'EXPIRED', 'SUSPENDED', 'REVOKED', 'BANNED',
]);
export type LicenseStatus = z.infer<typeof LicenseStatusSchema>;

export const LicenseKeySchema = z.string().regex(
  /^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/,
  'Invalid license key format (expected AEGIS-XXXX-XXXX-XXXX-XXXX)',
);

export const FingerprintSchema = z.string().regex(
  /^sha256:[0-9a-f]{64}/,
  'Fingerprint must be sha256:<64 hex chars>',
);

export const LicenseSchema = z.object({
  id: z.string(),
  key: LicenseKeySchema,
  productId: z.string(),
  policyId: z.string(),
  customerId: z.string(),
  status: LicenseStatusSchema,
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  entitlements: z.object({
    seats: z.number().optional(),
    features: z.array(z.string()).optional(),
    limits: z.record(z.number()).optional(),
  }),
  machineCount: z.number(),
  certificate: z.string().optional(),
});

// ── Machine ────────────────────────────────────────────────────────────

export const MachineLockStateSchema = z.enum(['NORMAL', 'WARNED', 'LOCKED', 'WIPED']);
export type MachineLockState = z.infer<typeof MachineLockStateSchema>;

export const MachineSchema = z.object({
  id: z.string(),
  licenseId: z.string(),
  fingerprint: z.string(),
  name: z.string().nullable(),
  os: z.string().nullable(),
  appVersion: z.string().nullable(),
  activatedAt: z.string().datetime(),
  lastSeenAt: z.string().datetime(),
  deactivatedAt: z.string().datetime().nullable(),
  lockState: MachineLockStateSchema,
  country: z.string().optional(),
  countryFlag: z.string().optional(),
});

// ── Activation ─────────────────────────────────────────────────────────

export const ActivateLicenseRequestSchema = z.object({
  licenseKey: LicenseKeySchema,
  fingerprint: FingerprintSchema,
  machineName: z.string().min(1).max(128),
  os: z.string().min(1).max(64),
  appVersion: z.string().min(1).max(32),
});

export const ActivateLicenseResponseSchema = z.object({
  activationId: z.string(),
  certificate: z.string(),
  expiresAt: z.string().datetime(),
  entitlements: z.record(z.unknown()),
  nextHeartbeatBy: z.string().datetime(),
  signingPublicKey: z.string(),
});

// ── Heartbeat ──────────────────────────────────────────────────────────

export const HeartbeatRequestSchema = z.object({
  certificate: z.string().min(1),
  fingerprint: FingerprintSchema,
});

export const HeartbeatResponseSchema = z.object({
  certificate: z.string().nullable(),
  expiresAt: z.string().nullable(),
  nextHeartbeatBy: z.string(),
  pendingCommand: z.unknown().nullable(),
  licenseStatus: z.string(),
  entitlements: z.unknown(),
});

// ── Validate ───────────────────────────────────────────────────────────

export const ValidateRequestSchema = z.object({
  licenseKey: LicenseKeySchema,
  fingerprint: FingerprintSchema,
});

export const ValidateResponseSchema = z.object({
  valid: z.boolean(),
  status: z.string(),
  reason: z.string().optional(),
  expiresAt: z.string().nullable(),
});

// ── Auth ───────────────────────────────────────────────────────────────

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12).max(128),
});

export const LoginResponseSchema = z.object({
  status: z.enum(['mfa_required', 'ok']),
  mfaToken: z.string().optional(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  expiresIn: z.number().optional(),
  user: z.object({
    id: z.string(),
    email: z.string(),
    role: z.string(),
    mfaEnabled: z.boolean(),
  }).optional(),
});

export const SignupRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12).max(128),
  organizationId: z.string(),
});

export const RefreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
});

export const RefreshResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number(),
});

// ── Device Authorization Grant (RFC 8628) ──────────────────────────────

export const DeviceCodeResponseSchema = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_uri: z.string(),
  expires_in: z.number(),
  interval: z.number(),
});

export const DeviceTokenResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  token_type: z.literal('Bearer'),
  expires_in: z.number(),
});

// ── Remote Command ─────────────────────────────────────────────────────

export const CommandTypeSchema = z.enum(['LOCK', 'UNLOCK', 'WIPE_LICENSE', 'FORCE_HEARTBEAT']);

export const IssueCommandRequestSchema = z.object({
  type: CommandTypeSchema,
  reason: z.string().min(1).max(500),
  requiresDualControl: z.boolean().optional(),
});

export const RemoteCommandSchema = z.object({
  command: CommandTypeSchema,
  commandId: z.string(),
  reason: z.string(),
  issuedAt: z.string().datetime(),
});

export const CommandAckSchema = z.object({
  commandId: z.string(),
  status: z.enum(['ACKNOWLEDGED', 'FAILED']),
  executedAt: z.string().datetime(),
  error: z.string().optional(),
});

// ── Wallet ─────────────────────────────────────────────────────────────

export const WalletTransactionTypeSchema = z.enum(['DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT', 'REFUND']);
export const PaymentProviderSchema = z.enum(['STRIPE', 'NOWPAYMENTS']);
export const TransactionStatusSchema = z.enum(['PENDING', 'CONFIRMED', 'FAILED', 'EXPIRED']);

export const WalletTransactionSchema = z.object({
  id: z.string(),
  walletId: z.string(),
  customerId: z.string(),
  type: WalletTransactionTypeSchema,
  amountCents: z.number(),
  currency: z.string(),
  provider: PaymentProviderSchema,
  providerRef: z.string().nullable(),
  status: TransactionStatusSchema,
  metadata: z.record(z.unknown()).nullable(),
  createdAt: z.string().datetime(),
});

// ── Usage / Entitlements ───────────────────────────────────────────────

export const UsageEventSchema = z.object({
  id: z.string().min(1),
  customerId: z.string().min(1),
  licenseId: z.string().optional(),
  feature: z.string().min(1),
  quantity: z.number().int().positive(),
  metadata: z.record(z.unknown()).optional(),
  timestamp: z.string(),
});

export const UsageReportSchema = z.object({
  events: z.array(UsageEventSchema).min(1).max(500),
});

export const EntitlementEvaluationSchema = z.object({
  flagKey: z.string(),
  value: z.union([z.boolean(), z.number(), z.string()]),
  source: z.enum(['ORG', 'PLAN', 'CUSTOMER', 'LICENSE']),
  sourceId: z.string(),
  reason: z.string().nullable(),
  usage: z.object({
    current: z.number(),
    limit: z.number().nullable(),
    percentage: z.number().nullable(),
    state: z.enum(['normal', 'approaching', 'warning', 'exceeded']),
  }).optional(),
});

// ── Customer ───────────────────────────────────────────────────────────

export const CustomerSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  plan: z.string(),
  stripeCustomerId: z.string().nullable(),
  locale: z.string(),
  country: z.string().optional(),
  walletBalanceCents: z.number(),
  createdAt: z.string().datetime(),
});

// ── API Error ──────────────────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.unknown()).optional(),
    requestId: z.string(),
  }),
});

// ── Policy ─────────────────────────────────────────────────────────────

export const PolicyTypeSchema = z.enum(['PERPETUAL', 'SUBSCRIPTION', 'TRIAL', 'FLOATING']);

export const PolicySchema = z.object({
  id: z.string(),
  productId: z.string(),
  name: z.string(),
  type: PolicyTypeSchema,
  durationDays: z.number().nullable(),
  maxActivations: z.number(),
  gracePeriodDays: z.number(),
  heartbeatHours: z.number(),
  entitlements: z.record(z.unknown()),
});

// ── Product ────────────────────────────────────────────────────────────

export const ProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  organizationId: z.string(),
});

// ── Export everything ──────────────────────────────────────────────────

export type License = z.infer<typeof LicenseSchema>;
export type Machine = z.infer<typeof MachineSchema>;
export type ActivateLicenseRequest = z.infer<typeof ActivateLicenseRequestSchema>;
export type ActivateLicenseResponse = z.infer<typeof ActivateLicenseResponseSchema>;
export type HeartbeatRequest = z.infer<typeof HeartbeatRequestSchema>;
export type HeartbeatResponse = z.infer<typeof HeartbeatResponseSchema>;
export type ValidateRequest = z.infer<typeof ValidateRequestSchema>;
export type ValidateResponse = z.infer<typeof ValidateResponseSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
export type SignupRequest = z.infer<typeof SignupRequestSchema>;
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;
export type DeviceCodeResponse = z.infer<typeof DeviceCodeResponseSchema>;
export type DeviceTokenResponse = z.infer<typeof DeviceTokenResponseSchema>;
export type IssueCommandRequest = z.infer<typeof IssueCommandRequestSchema>;
export type RemoteCommand = z.infer<typeof RemoteCommandSchema>;
export type CommandAck = z.infer<typeof CommandAckSchema>;
export type WalletTransaction = z.infer<typeof WalletTransactionSchema>;
export type UsageEvent = z.infer<typeof UsageEventSchema>;
export type UsageReport = z.infer<typeof UsageReportSchema>;
export type EntitlementEvaluation = z.infer<typeof EntitlementEvaluationSchema>;
export type Customer = z.infer<typeof CustomerSchema>;
export type Policy = z.infer<typeof PolicySchema>;
export type Product = z.infer<typeof ProductSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type CommandType = z.infer<typeof CommandTypeSchema>;
