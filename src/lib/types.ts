/**
 * Aegis — shared TypeScript types for client-facing data shapes.
 *
 * These mirror the Prisma models but are kept as plain interfaces (no
 * `Date` objects — everything is `string` ISO-8601) so they JSON-serialize
 * cleanly across the API boundary and stay usable in client components.
 *
 * WHY A SEPARATE FILE (vs. importing from `@prisma/client`)?
 *   1. The Prisma client is a server-only dependency — importing it from
 *      client components would balloon the bundle and leak DB credentials.
 *   2. Prisma's `DateTime` becomes `Date` in TS, which doesn't survive
 *      JSON serialization. We use `string` here so the type matches the
 *      actual on-the-wire shape.
 *   3. Some fields (like `License.customer`, `Machine.customerName`) are
 *      joined at the API layer — they're not Prisma columns. The
 *      interfaces here reflect the API response shape, not the DB row.
 *
 * Source of truth: prisma/schema.prisma. Update both together.
 */

// ── Unions (mirror Prisma enums) ────────────────────────────────────────

export type Role = 'OWNER' | 'ADMIN' | 'BILLING' | 'SUPPORT' | 'READONLY' | 'CUSTOMER';

export type PolicyType = 'PERPETUAL' | 'SUBSCRIPTION' | 'TRIAL' | 'FLOATING';

export type LicenseStatus =
  | 'PENDING'
  | 'ACTIVE'
  | 'TRIAL'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'REVOKED'
  | 'BANNED';

export type MachineLockState = 'NORMAL' | 'WARNED' | 'LOCKED' | 'WIPED';

export type CommandType = 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT';

export type CommandStatus = 'PENDING' | 'DELIVERED' | 'ACKNOWLEDGED' | 'FAILED';

export type TransactionType = 'DEPOSIT' | 'WITHDRAWAL' | 'ADJUSTMENT' | 'REFUND';

export type PaymentProvider = 'STRIPE' | 'NOWPAYMENTS';

export type TransactionStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED';

export type TicketStatus = 'OPEN' | 'RESOLVED' | 'ESCALATED';

export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

// ── Shapes ──────────────────────────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: string;
  createdAt: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  mfaEnabled: boolean;
  locale: string;
  passkeyEnrolled?: boolean;
  totpEnrolled?: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  organizationId?: string;
}

export interface Policy {
  id: string;
  productId: string;
  name: string;
  type: PolicyType;
  durationDays: number | null;
  maxActivations: number;
  gracePeriodDays: number;
  heartbeatHours: number;
  entitlements: {
    seats?: number;
    features?: string[];
    limits?: Record<string, number>;
  };
}

export interface Customer {
  id: string;
  email: string;
  name: string | null;
  plan: string;
  stripeCustomerId: string | null;
  locale: string;
  country: string | null;
  countryFlag: string | null;
  walletBalanceCents: number;
  createdAt: string;
  organizationId?: string;
}

export interface Machine {
  id: string;
  licenseId: string;
  fingerprint: string;
  name: string | null;
  os: string | null;
  appVersion: string | null;
  country: string | null;
  countryFlag: string | null;
  activatedAt: string;
  lastSeenAt: string;
  deactivatedAt: string | null;
  lockState: MachineLockState;
  // Joined fields (populated by API)
  licenseKey?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
}

export interface License {
  id: string;
  key: string;
  productId: string;
  policyId: string;
  customerId: string;
  status: LicenseStatus;
  issuedAt: string;
  expiresAt: string | null;
  entitlements: {
    seats?: number;
    features?: string[];
    limits?: Record<string, number>;
  };
  certificate: string | null;
  metadata: Record<string, unknown> | null;
  machineCount?: number;
  // Joined fields (populated by API)
  customer?: { name: string | null; email: string; countryFlag: string | null } | null;
  productName?: string | null;
}

export interface DeviceCommand {
  id: string;
  machineId: string;
  type: CommandType;
  reason: string;
  issuedByUserId: string | null;
  issuedBy: string | null;
  issuedByName?: string | null;
  requiresDualControl: boolean;
  approvedByUserId: string | null;
  approvedByName?: string | null;
  issuedAt: string;
  acknowledgedAt: string | null;
  status: CommandStatus;
  metadata: Record<string, unknown> | null;
}

export interface TamperSignal {
  id: string;
  machineId: string;
  signalType: string;
  riskScore: number;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  organizationId: string;
  actorId: string | null;
  actor: string;
  actorName?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string | null;
  ip: string | null;
  userAgent?: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  walletId: string;
  customerId: string;
  type: TransactionType;
  amountCents: number;
  currency: string;
  provider: PaymentProvider;
  providerRef: string | null;
  status: TransactionStatus;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  // Joined fields (populated by API)
  customerName?: string | null;
  customerFlag?: string | null;
}

export interface SupportTicket {
  id: string;
  customerId: string;
  customer: string;
  customerName?: string | null;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  messages: { from: 'customer' | 'agent'; body: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
  revoked: boolean;
  revokedAt?: string | null;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  signingSecret: string;
  active: boolean;
  createdAt: string;
}
