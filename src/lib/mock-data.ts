/**
 * Aegis mock data layer — mirrors the Prisma schema from the master spec.
 *
 * Every value here is intentional and consistent across views so that the
 * admin dashboard renders like a real running instance: KPI deltas on the
 * overview match the underlying license/customer/wallet tables, audit log
 * entries reference real IDs in those tables, and tamper signals line up
 * with the machines they're reported against.
 *
 * In production these types come from `packages/shared-types` (Zod schemas)
 * and the data comes from the NestJS API. The shapes here are identical.
 */

export type Role = 'OWNER' | 'ADMIN' | 'BILLING' | 'SUPPORT' | 'READONLY';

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
  passkeyEnrolled: boolean;
  totpEnrolled: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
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
  createdAt: string;
  walletBalanceCents: number;
  country: string;
  countryFlag: string;
}

export interface Machine {
  id: string;
  licenseId: string;
  fingerprint: string;
  name: string;
  os: string;
  appVersion: string;
  activatedAt: string;
  lastSeenAt: string;
  deactivatedAt: string | null;
  lockState: MachineLockState;
  country: string;
  countryFlag: string;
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
  };
  machineCount: number;
  certificate: string; // mock EdDSA JWT
}

export interface DeviceCommand {
  id: string;
  machineId: string;
  type: CommandType;
  reason: string;
  issuedByUserId: string;
  issuedBy: string;
  requiresDualControl: boolean;
  approvedByUserId: string | null;
  issuedAt: string;
  acknowledgedAt: string | null;
  status: CommandStatus;
}

export interface TamperSignal {
  id: string;
  machineId: string;
  signalType:
    | 'signature_failure'
    | 'integrity_mismatch'
    | 'debugger_detected'
    | 'clock_rollback'
    | 'fingerprint_fanout';
  riskScore: number; // 0-100
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actor: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  ip: string | null;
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
}

export interface SupportTicket {
  id: string;
  subject: string;
  customerId: string;
  customer: string;
  status: TicketStatus;
  priority: TicketPriority;
  updatedAt: string;
  createdAt: string;
  messages: { from: 'customer' | 'agent'; body: string; at: string }[];
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
  revoked: boolean;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  signingSecret: string;
  createdAt: string;
}

// ------------------------------------------------------------------
// Mock dataset
// ------------------------------------------------------------------

export const currentOrg: Organization = {
  id: 'org_aegis_demo',
  name: 'Aegis Demo Org',
  slug: 'aegis-demo',
  plan: 'enterprise',
  createdAt: '2025-09-01T00:00:00Z',
};

export const currentUser: User = {
  id: 'usr_owner_001',
  email: 'owner@aegis-demo.io',
  name: 'Avery Chen',
  role: 'OWNER',
  mfaEnabled: true,
  locale: 'en',
  passkeyEnrolled: true,
  totpEnrolled: true,
};

export const products: Product[] = [
  { id: 'prd_atlas', name: 'Atlas Desktop Suite', slug: 'atlas' },
  { id: 'prd_orbit', name: 'Orbit Designer', slug: 'orbit' },
  { id: 'prd_vault', name: 'Vault Sync Pro', slug: 'vault' },
];

export const policies: Policy[] = [
  {
    id: 'pol_atlas_pro',
    productId: 'prd_atlas',
    name: 'Atlas Pro — Annual',
    type: 'SUBSCRIPTION',
    durationDays: 365,
    maxActivations: 5,
    gracePeriodDays: 14,
    heartbeatHours: 24,
    entitlements: { seats: 5, features: ['pro-export', 'priority-sync', 'team-lib'], limits: { projects: 250 } },
  },
  {
    id: 'pol_atlas_trial',
    productId: 'prd_atlas',
    name: 'Atlas — 14-day Trial',
    type: 'TRIAL',
    durationDays: 14,
    maxActivations: 1,
    gracePeriodDays: 2,
    heartbeatHours: 48,
    entitlements: { seats: 1, features: ['pro-export'], limits: { projects: 3 } },
  },
  {
    id: 'pol_atlas_perp',
    productId: 'prd_atlas',
    name: 'Atlas — Perpetual',
    type: 'PERPETUAL',
    durationDays: null,
    maxActivations: 3,
    gracePeriodDays: 30,
    heartbeatHours: 168,
    entitlements: { seats: 3, features: ['pro-export', 'offline-mode'] },
  },
  {
    id: 'pol_orbit_team',
    productId: 'prd_orbit',
    name: 'Orbit — Team Floating',
    type: 'FLOATING',
    durationDays: 30,
    maxActivations: 25,
    gracePeriodDays: 7,
    heartbeatHours: 4,
    entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'], limits: { assets: 5000 } },
  },
  {
    id: 'pol_vault_indiv',
    productId: 'prd_vault',
    name: 'Vault — Individual',
    type: 'SUBSCRIPTION',
    durationDays: 30,
    maxActivations: 2,
    gracePeriodDays: 7,
    heartbeatHours: 24,
    entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] },
  },
];

export const customers: Customer[] = [
  { id: 'cus_001', email: 'amelia.tan@studio-nine.co', name: 'Amelia Tan', plan: 'enterprise', stripeCustomerId: 'cus_stripe_001', locale: 'en', createdAt: '2025-11-12T10:30:00Z', walletBalanceCents: 184500, country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'cus_002', email: 'bruno.marchand@lecafe.fr', name: 'Bruno Marchand', plan: 'pro', stripeCustomerId: 'cus_stripe_002', locale: 'fr', createdAt: '2025-12-04T14:20:00Z', walletBalanceCents: 4200, country: 'France', countryFlag: '🇫🇷' },
  { id: 'cus_003', email: 'chen.wei@longmarch.cn', name: 'Chen Wei', plan: 'pro', stripeCustomerId: 'cus_stripe_003', locale: 'zh-Hans', createdAt: '2026-01-18T03:15:00Z', walletBalanceCents: 0, country: 'China', countryFlag: '🇨🇳' },
  { id: 'cus_004', email: 'daria.kowalski@waw.pl', name: 'Daria Kowalski', plan: 'starter', stripeCustomerId: 'cus_stripe_004', locale: 'en', createdAt: '2026-02-22T09:45:00Z', walletBalanceCents: 9900, country: 'Poland', countryFlag: '🇵🇱' },
  { id: 'cus_005', email: 'emir.alrashid@demo.sa', name: 'Emir Al-Rashid', plan: 'enterprise', stripeCustomerId: 'cus_stripe_005', locale: 'ar', createdAt: '2026-03-08T11:00:00Z', walletBalanceCents: 75000, country: 'Saudi Arabia', countryFlag: '🇸🇦' },
  { id: 'cus_006', email: 'fedor.ivanov@moscow.ru', name: 'Fedor Ivanov', plan: 'pro', stripeCustomerId: 'cus_stripe_006', locale: 'ru', createdAt: '2026-04-14T16:30:00Z', walletBalanceCents: 12500, country: 'Russia', countryFlag: '🇷🇺' },
  { id: 'cus_007', email: 'grace.okafor@lagos.io', name: 'Grace Okafor', plan: 'starter', stripeCustomerId: 'cus_stripe_007', locale: 'en', createdAt: '2026-05-02T08:10:00Z', walletBalanceCents: 0, country: 'Nigeria', countryFlag: '🇳🇬' },
  { id: 'cus_008', email: 'hiroshi.sato@tokyo.jp', name: 'Hiroshi Sato', plan: 'enterprise', stripeCustomerId: 'cus_stripe_008', locale: 'en', createdAt: '2026-05-19T22:00:00Z', walletBalanceCents: 312000, country: 'Japan', countryFlag: '🇯🇵' },
  { id: 'cus_009', email: 'inès.fontaine@montréal.ca', name: 'Inès Fontaine', plan: 'pro', stripeCustomerId: 'cus_stripe_009', locale: 'fr', createdAt: '2026-06-03T13:40:00Z', walletBalanceCents: 5500, country: 'Canada', countryFlag: '🇨🇦' },
  { id: 'cus_010', email: 'jana.kruger@berlin.de', name: 'Jana Krüger', plan: 'pro', stripeCustomerId: 'cus_stripe_010', locale: 'en', createdAt: '2026-06-21T19:25:00Z', walletBalanceCents: 18700, country: 'Germany', countryFlag: '🇩🇪' },
  { id: 'cus_011', email: 'khalid.mansour@doha.qa', name: 'Khalid Mansour', plan: 'enterprise', stripeCustomerId: null, locale: 'ar', createdAt: '2026-07-01T07:30:00Z', walletBalanceCents: 215000, country: 'Qatar', countryFlag: '🇶🇦' },
  { id: 'cus_012', email: 'liam.murphy@dublin.ie', name: 'Liam Murphy', plan: 'starter', stripeCustomerId: 'cus_stripe_012', locale: 'en', createdAt: '2026-07-12T11:55:00Z', walletBalanceCents: 2500, country: 'Ireland', countryFlag: '🇮🇪' },
];

const LICENSE_KEY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function genKey(): string {
  // Per §8.2: "backed by a cryptographically random secret, never sequential/guessable."
  // Uses crypto.getRandomValues — not Math.random.
  const seg = () => {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => LICENSE_KEY_ALPHABET[b % LICENSE_KEY_ALPHABET.length]).join('');
  };
  return `AEGIS-${seg()}-${seg()}-${seg()}-${seg()}`;
}

function genFingerprint(): string {
  const hex = '0123456789abcdef';
  return `sha256:${Array.from({ length: 32 }, () => hex[Math.floor(Math.random() * 16)]).join('')}…`;
}

// Deterministic seeded licenses so the dashboard renders consistently.
const now = Date.now();
const day = 86_400_000;

function dateISO(daysAgo: number): string {
  return new Date(now - daysAgo * day).toISOString();
}

export const licenses: License[] = [
  { id: 'lic_001', key: 'AEGIS-7K2P-9XQR-4M1T-VBWZ', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_001', status: 'ACTIVE', issuedAt: dateISO(120), expiresAt: dateISO(-245), entitlements: { seats: 5, features: ['pro-export', 'priority-sync', 'team-lib'] }, machineCount: 3, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwMSIsImN1c3QiOiJjdXNfMDAxIiwiZnAiOiJzaGEyNTY6OWYyYzRlMWEuLi4iLCJlbnQiOnsic2VhdHMiOjUsImZlYXR1cmVzIjpbInByby1leHBvcnQiLCJwcmlvcml0eS1zeW5jIiwidGVhbS1saWIiXX0sImlhdCI6MTc1MzIwMDAwMCwiZXhwIjoxNzg0NzM2MDAwLCJub25jZSI6ImI2ZjFlMmE5In0.7Vq2xH8sQ9pK3mN1rZ4tY6bL0cD5eF2aG7hI3jK8oM' },
  { id: 'lic_002', key: 'AEGIS-3MQ8-2RTY-6KZ9-XDHL', productId: 'prd_atlas', policyId: 'pol_atlas_trial', customerId: 'cus_004', status: 'TRIAL', issuedAt: dateISO(8), expiresAt: dateISO(-6), entitlements: { seats: 1, features: ['pro-export'] }, machineCount: 1, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwMiIsImVudCI6eyJzZWF0cyI6MSwiZmVhdHVyZXMiOlsicHJvLWV4cG9ydCJdfX0.sig' },
  { id: 'lic_003', key: 'AEGIS-9F4N-7PWX-3BQC-8RTK', productId: 'prd_atlas', policyId: 'pol_atlas_perp', customerId: 'cus_008', status: 'ACTIVE', issuedAt: dateISO(420), expiresAt: null, entitlements: { seats: 3, features: ['pro-export', 'offline-mode'] }, machineCount: 2, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwMyJ9.sig' },
  { id: 'lic_004', key: 'AEGIS-1XBC-5VNM-2LDK-9HQW', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_005', status: 'ACTIVE', issuedAt: dateISO(95), expiresAt: dateISO(-270), entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'] }, machineCount: 18, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNCJ9.sig' },
  { id: 'lic_005', key: 'AEGIS-6KPR-8TQW-4MNZ-2BJF', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_011', status: 'ACTIVE', issuedAt: dateISO(20), expiresAt: dateISO(-10), entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'] }, machineCount: 22, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNSJ9.sig' },
  { id: 'lic_006', key: 'AEGIS-4QWX-9LZP-7RBT-3KNY', productId: 'prd_vault', policyId: 'pol_vault_indiv', customerId: 'cus_002', status: 'ACTIVE', issuedAt: dateISO(180), expiresAt: dateISO(-5), entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] }, machineCount: 2, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNiJ9.sig' },
  { id: 'lic_007', key: 'AEGIS-8TBC-3XQM-6VWZ-5PRK', productId: 'prd_vault', policyId: 'pol_vault_indiv', customerId: 'cus_009', status: 'ACTIVE', issuedAt: dateISO(48), expiresAt: dateISO(-17), entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] }, machineCount: 1, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNyJ9.sig' },
  { id: 'lic_008', key: 'AEGIS-2KPQ-7RZT-9LXC-4MNV', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_006', status: 'SUSPENDED', issuedAt: dateISO(60), expiresAt: dateISO(-305), entitlements: { seats: 5, features: ['pro-export', 'priority-sync'] }, machineCount: 1, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwOCJ9.sig' },
  { id: 'lic_009', key: 'AEGIS-5MNK-1PQR-8WZL-3TBC', productId: 'prd_atlas', policyId: 'pol_atlas_trial', customerId: 'cus_007', status: 'EXPIRED', issuedAt: dateISO(35), expiresAt: dateISO(21), entitlements: { seats: 1, features: ['pro-export'] }, machineCount: 0, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwOSJ9.sig' },
  { id: 'lic_010', key: 'AEGIS-7WZP-3KBC-9XRT-6MNV', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_010', status: 'ACTIVE', issuedAt: dateISO(31), expiresAt: dateISO(-1), entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'] }, machineCount: 7, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMCJ9.sig' },
  { id: 'lic_011', key: 'AEGIS-9QRT-4WZL-7MBC-2XNP', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_003', status: 'BANNED', issuedAt: dateISO(180), expiresAt: dateISO(-185), entitlements: { seats: 5, features: ['pro-export', 'priority-sync'] }, machineCount: 4, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMSJ9.sig' },
  { id: 'lic_012', key: 'AEGIS-1LZP-6MRT-3WBC-8KQV', productId: 'prd_vault', policyId: 'pol_vault_indiv', customerId: 'cus_012', status: 'PENDING', issuedAt: dateISO(1), expiresAt: dateISO(-29), entitlements: { seats: 2, features: ['end-to-end-encrypt'] }, machineCount: 0, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMiJ9.sig' },
  { id: 'lic_013', key: 'AEGIS-3BCR-8WZM-5LQX-9KNP', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_008', status: 'REVOKED', issuedAt: dateISO(500), expiresAt: dateISO(60), entitlements: { seats: 5, features: ['pro-export'] }, machineCount: 0, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMyJ9.sig' },
  { id: 'lic_014', key: 'AEGIS-6RTW-2ZNP-9BKM-4LQX', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_001', status: 'ACTIVE', issuedAt: dateISO(15), expiresAt: dateISO(-350), entitlements: { seats: 5, features: ['pro-export', 'priority-sync', 'team-lib'] }, machineCount: 2, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxNCJ9.sig' },
  { id: 'lic_015', key: 'AEGIS-8KMZ-5LQX-3WNP-7BRT', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_005', status: 'ACTIVE', issuedAt: dateISO(12), expiresAt: dateISO(-18), entitlements: { seats: 25, features: ['floating-pool'] }, machineCount: 5, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxNSJ9.sig' },
];

export const machines: Machine[] = [
  { id: 'mch_001', licenseId: 'lic_001', fingerprint: 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6…', name: 'AMELIA-MBP-14', os: 'macOS 15.2', appVersion: '3.4.1', activatedAt: dateISO(118), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_002', licenseId: 'lic_001', fingerprint: 'sha256:3b7d8a2c9e1f5a6b4c8d2e3f7a9b1c5d6e8f2a4b7c9d3e1f6a8b…', name: 'AMELIA-STUDIO', os: 'Windows 11 Pro', appVersion: '3.4.1', activatedAt: dateISO(115), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_003', licenseId: 'lic_001', fingerprint: 'sha256:5e8a1c4b7d2f3a9e6b8c1d4f7a2e5b9c3d6a8f1e4b7c2d5a9e…', name: 'AMELIA-LAPTOP', os: 'Ubuntu 24.04 LTS', appVersion: '3.4.0', activatedAt: dateISO(60), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_004', licenseId: 'lic_002', fingerprint: 'sha256:7a3b9c5e1d8f2a4b6c9e3d7a1f5b8c2e6a9d4f7b1c3e5a8d2…', name: 'DARIA-PC', os: 'Windows 11 Home', appVersion: '3.4.1', activatedAt: dateISO(8), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Poland', countryFlag: '🇵🇱' },
  { id: 'mch_005', licenseId: 'lic_003', fingerprint: 'sha256:9c2e6a8b1d4f7c3e5a9b2d6f1c8a4e7b3d5a9c2e6f8b1d4a7…', name: 'HIROSHI-WORKSTATION', os: 'macOS 15.2', appVersion: '3.4.1', activatedAt: dateISO(420), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Japan', countryFlag: '🇯🇵' },
  { id: 'mch_006', licenseId: 'lic_003', fingerprint: 'sha256:4b7a1c9e3d6f8a2c5b9e1d4f7a3c6b8a2e5d9c1f4b7a3e6d8…', name: 'HIROSHI-PORTABLE', os: 'Windows 11 Pro', appVersion: '3.4.1', activatedAt: dateISO(415), lastSeenAt: dateISO(2), deactivatedAt: null, lockState: 'NORMAL', country: 'Japan', countryFlag: '🇯🇵' },
  { id: 'mch_007', licenseId: 'lic_004', fingerprint: 'sha256:2c5b8a1e4d7f3a9b6c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3…', name: 'EMIR-DESKTOP-SA', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: dateISO(90), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Saudi Arabia', countryFlag: '🇸🇦' },
  { id: 'mch_008', licenseId: 'lic_004', fingerprint: 'sha256:8d3a5c9e1b6f4a2c7e5d8b1a3f6c9e2b5d8a1f4c7e3b6a9d2…', name: 'EMIR-LAPTOP-SA', os: 'macOS 15.1', appVersion: '2.8.4', activatedAt: dateISO(85), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'WARNED', country: 'Saudi Arabia', countryFlag: '🇸🇦' },
  { id: 'mch_009', licenseId: 'lic_005', fingerprint: 'sha256:6e1c4b8a3d7f2a9c5e1b4d8a6f3c9e2b5a8d1f4c7e3b6a9d2…', name: 'KHALID-WORKSTATION', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: dateISO(18), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Qatar', countryFlag: '🇶🇦' },
  { id: 'mch_010', licenseId: 'lic_006', fingerprint: 'sha256:1a4d7b2e5c8f3a6b9d1c4e7a2f5b8c3e6a9d2f5b8c1e4a7d3…', name: 'BRUNO-MBP', os: 'macOS 15.2', appVersion: '1.9.2', activatedAt: dateISO(180), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'France', countryFlag: '🇫🇷' },
  { id: 'mch_011', licenseId: 'lic_006', fingerprint: 'sha256:3c6a9b2e5d8f1a4c7b3e6a9d2f5b8c1e4a7d3f6b9c2e5a8d1…', name: 'BRUNO-IPAD', os: 'iPadOS 18.2', appVersion: '1.9.2', activatedAt: dateISO(170), lastSeenAt: dateISO(15), deactivatedAt: null, lockState: 'NORMAL', country: 'France', countryFlag: '🇫🇷' },
  { id: 'mch_012', licenseId: 'lic_007', fingerprint: 'sha256:9b2e5c8a1d4f7a3b6c9e2d5a8f1c4b7e3a6d9c2f5b8a1e4d7…', name: 'INES-MACBOOK', os: 'macOS 15.0', appVersion: '1.9.2', activatedAt: dateISO(48), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Canada', countryFlag: '🇨🇦' },
  { id: 'mch_013', licenseId: 'lic_008', fingerprint: 'sha256:5d8a3c6b9e2f1a4c7b3e6d8a1f5b9c2e7a4d3f6b8c1e5a9d2…', name: 'FEDOR-PC', os: 'Windows 11 Pro', appVersion: '3.4.0', activatedAt: dateISO(55), lastSeenAt: dateISO(20), deactivatedAt: null, lockState: 'LOCKED', country: 'Russia', countryFlag: '🇷🇺' },
  { id: 'mch_014', licenseId: 'lic_010', fingerprint: 'sha256:2f5b8c1e4a7d3a6b9c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3…', name: 'JANA-DESKTOP', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: dateISO(30), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Germany', countryFlag: '🇩🇪' },
  { id: 'mch_015', licenseId: 'lic_011', fingerprint: 'sha256:7c3e6a9d2f5b8c1e4a7d3a6b9c2e5d8a1f4b7c3e6a9d2f5b8…', name: 'CHEN-CRACKED-PC', os: 'Windows 11 Pro', appVersion: '3.4.1-patched', activatedAt: dateISO(170), lastSeenAt: dateISO(3), deactivatedAt: null, lockState: 'WIPED', country: 'China', countryFlag: '🇨🇳' },
  { id: 'mch_016', licenseId: 'lic_014', fingerprint: 'sha256:4a7d3f6b9c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3f6b9c2e5d…', name: 'AMELIA-TRAVEL', os: 'macOS 15.2', appVersion: '3.4.1', activatedAt: dateISO(14), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_017', licenseId: 'lic_015', fingerprint: 'sha256:6b9c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3f6b9c2e5d8a1f4…', name: 'EMIR-RENDER-01', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: dateISO(11), lastSeenAt: dateISO(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Saudi Arabia', countryFlag: '🇸🇦' },
];

export const deviceCommands: DeviceCommand[] = [
  { id: 'cmd_001', machineId: 'mch_013', type: 'LOCK', reason: 'payment_failed', issuedByUserId: 'usr_billing_bot', issuedBy: 'billing-automation', requiresDualControl: false, approvedByUserId: null, issuedAt: dateISO(20), acknowledgedAt: dateISO(19), status: 'ACKNOWLEDGED' },
  { id: 'cmd_002', machineId: 'mch_015', type: 'WIPE_LICENSE', reason: 'tamper_confirmed:integrity_mismatch+signature_failure', issuedByUserId: 'usr_owner_001', issuedBy: 'Avery Chen', requiresDualControl: true, approvedByUserId: 'usr_admin_002', issuedAt: dateISO(3), acknowledgedAt: dateISO(3), status: 'ACKNOWLEDGED' },
  { id: 'cmd_003', machineId: 'mch_008', type: 'LOCK', reason: 'high_risk_tamper_signal', issuedByUserId: 'usr_admin_002', issuedBy: 'Priya Subramanian', requiresDualControl: false, approvedByUserId: null, issuedAt: dateISO(2), acknowledgedAt: null, status: 'PENDING' },
  { id: 'cmd_004', machineId: 'mch_006', type: 'FORCE_HEARTBEAT', reason: 'stale_heartbeat', issuedByUserId: 'usr_support_003', issuedBy: 'Marcus Webb', requiresDualControl: false, approvedByUserId: null, issuedAt: dateISO(2), acknowledgedAt: dateISO(1), status: 'ACKNOWLEDGED' },
  { id: 'cmd_005', machineId: 'mch_015', type: 'LOCK', reason: 'pre_wipe_escalation_step', issuedByUserId: 'usr_admin_002', issuedBy: 'Priya Subramanian', requiresDualControl: false, approvedByUserId: null, issuedAt: dateISO(5), acknowledgedAt: dateISO(5), status: 'ACKNOWLEDGED' },
];

export const tamperSignals: TamperSignal[] = [
  { id: 'tsg_001', machineId: 'mch_015', signalType: 'signature_failure', riskScore: 95, metadata: { expected_key: 'aegis_pk_v1', provided_key: 'unknown', cert_serial: 'lic_011' }, createdAt: dateISO(5) },
  { id: 'tsg_002', machineId: 'mch_015', signalType: 'integrity_mismatch', riskScore: 92, metadata: { sdk_hash_expected: 'sha256:4b7c…', sdk_hash_observed: 'sha256:9e2f…' }, createdAt: dateISO(5) },
  { id: 'tsg_003', machineId: 'mch_015', signalType: 'debugger_detected', riskScore: 70, metadata: { process: 'x64dbg.exe', pid: 4821 }, createdAt: dateISO(4) },
  { id: 'tsg_004', machineId: 'mch_008', signalType: 'clock_rollback', riskScore: 45, metadata: { jumped_back_minutes: 720 }, createdAt: dateISO(2) },
  { id: 'tsg_005', machineId: 'mch_013', signalType: 'fingerprint_fanout', riskScore: 35, metadata: { distinct_fps_24h: 4, license_max_seats: 5 }, createdAt: dateISO(18) },
  { id: 'tsg_006', machineId: 'mch_015', signalType: 'fingerprint_fanout', riskScore: 88, metadata: { distinct_fps_24h: 12, license_max_seats: 5 }, createdAt: dateISO(4) },
];

export const auditLogs: AuditLog[] = [
  { id: 'aud_001', actorId: 'usr_owner_001', actor: 'Avery Chen', action: 'license.issue', targetType: 'License', targetId: 'lic_012', targetLabel: 'AEGIS-1LZP-6MRT-3WBC-8KQV', ip: '203.0.113.42', metadata: { policy: 'pol_vault_indiv', customer: 'cus_012' }, createdAt: dateISO(1) },
  { id: 'aud_002', actorId: 'usr_admin_002', actor: 'Priya Subramanian', action: 'machine.lock', targetType: 'Machine', targetId: 'mch_008', targetLabel: 'EMIR-LAPTOP-SA', ip: '203.0.113.43', metadata: { reason: 'high_risk_tamper_signal', command_id: 'cmd_003' }, createdAt: dateISO(2) },
  { id: 'aud_003', actorId: 'usr_owner_001', actor: 'Avery Chen', action: 'machine.wipe', targetType: 'Machine', targetId: 'mch_015', targetLabel: 'CHEN-CRACKED-PC', ip: '203.0.113.42', metadata: { reason: 'tamper_confirmed', command_id: 'cmd_002', dual_control: true, approved_by: 'usr_admin_002' }, createdAt: dateISO(3) },
  { id: 'aud_004', actorId: 'usr_billing_bot', actor: 'billing-automation', action: 'license.suspend', targetType: 'License', targetId: 'lic_008', targetLabel: 'AEGIS-2KPQ-7RZT-9LXC-4MNV', ip: null, metadata: { reason: 'stripe_invoice_payment_failed', invoice: 'in_stripe_4452' }, createdAt: dateISO(20) },
  { id: 'aud_005', actorId: 'usr_support_003', actor: 'Marcus Webb', action: 'license.extend', targetType: 'License', targetId: 'lic_007', targetLabel: 'AEGIS-8TBC-3XQM-6VWZ-5PRK', ip: '203.0.113.45', metadata: { days: 14, reason: 'customer_support' }, createdAt: dateISO(2) },
  { id: 'aud_006', actorId: 'usr_owner_001', actor: 'Avery Chen', action: 'apikey.create', targetType: 'ApiKey', targetId: 'key_prod_001', targetLabel: 'Production server key', ip: '203.0.113.42', metadata: { scopes: ['licenses:write', 'machines:write'] }, createdAt: dateISO(8) },
  { id: 'aud_007', actorId: 'usr_admin_002', actor: 'Priya Subramanian', action: 'customer.impersonate', targetType: 'Customer', targetId: 'cus_004', targetLabel: 'Daria Kowalski', ip: '203.0.113.43', metadata: { duration_minutes: 15, reason: 'support_assist' }, createdAt: dateISO(4) },
  { id: 'aud_008', actorId: 'usr_billing_bot', actor: 'billing-automation', action: 'wallet.credit', targetType: 'WalletTransaction', targetId: 'wtx_091', targetLabel: 'NOWPayments deposit 0.0124 BTC', ip: null, metadata: { amount_cents: 31200, provider: 'NOWPAYMENTS', provider_ref: 'npay_8821abc' }, createdAt: dateISO(6) },
  { id: 'aud_009', actorId: 'usr_owner_001', actor: 'Avery Chen', action: 'policy.update', targetType: 'Policy', targetId: 'pol_orbit_team', targetLabel: 'Orbit — Team Floating', ip: '203.0.113.42', metadata: { field: 'maxActivations', from: 20, to: 25 }, createdAt: dateISO(15) },
  { id: 'aud_010', actorId: 'usr_admin_002', actor: 'Priya Subramanian', action: 'webhook.create', targetType: 'WebhookEndpoint', targetId: 'whk_003', targetLabel: 'https://hooks.atlas-app.io/aegis', ip: '203.0.113.43', metadata: { events: ['license.created', 'machine.activated'] }, createdAt: dateISO(30) },
  { id: 'aud_011', actorId: 'usr_owner_001', actor: 'Avery Chen', action: 'license.revoke', targetType: 'License', targetId: 'lic_013', targetLabel: 'AEGIS-3BCR-8WZM-5LQX-9KNP', ip: '203.0.113.42', metadata: { reason: 'chargeback_fraud' }, createdAt: dateISO(60) },
  { id: 'aud_012', actorId: 'usr_support_003', actor: 'Marcus Webb', action: 'ticket.resolve', targetType: 'SupportTicket', targetId: 'tkt_004', targetLabel: 'Activation limit reached', ip: '203.0.113.45', metadata: { resolution: 'extended_grace_3_days' }, createdAt: dateISO(3) },
];

export const walletTransactions: WalletTransaction[] = [
  { id: 'wtx_001', walletId: 'wal_001', customerId: 'cus_001', type: 'DEPOSIT', amountCents: 50000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_8841', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '4242' }, createdAt: dateISO(120) },
  { id: 'wtx_002', walletId: 'wal_001', customerId: 'cus_001', type: 'DEPOSIT', amountCents: 31200, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_8821abc', status: 'CONFIRMED', metadata: { coin: 'BTC', amount_crypto: '0.0124', confirmations: 3 }, createdAt: dateISO(6) },
  { id: 'wtx_003', walletId: 'wal_001', customerId: 'cus_001', type: 'ADJUSTMENT', amountCents: -2500, currency: 'USD', provider: 'STRIPE', providerRef: null, status: 'CONFIRMED', metadata: { reason: 'seat_add_on_30days', license_id: 'lic_014' }, createdAt: dateISO(15) },
  { id: 'wtx_004', walletId: 'wal_005', customerId: 'cus_005', type: 'DEPOSIT', amountCents: 75000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_9012', status: 'CONFIRMED', metadata: { card_brand: 'mc', last4: '5300' }, createdAt: dateISO(95) },
  { id: 'wtx_005', walletId: 'wal_008', customerId: 'cus_008', type: 'DEPOSIT', amountCents: 250000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_9933', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '1881' }, createdAt: dateISO(420) },
  { id: 'wtx_006', walletId: 'wal_008', customerId: 'cus_008', type: 'DEPOSIT', amountCents: 62000, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_7741def', status: 'CONFIRMED', metadata: { coin: 'USDT', amount_crypto: '620.00', network: 'trc20' }, createdAt: dateISO(60) },
  { id: 'wtx_007', walletId: 'wal_011', customerId: 'cus_011', type: 'DEPOSIT', amountCents: 215000, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_5523ghi', status: 'CONFIRMED', metadata: { coin: 'ETH', amount_crypto: '0.0715', network: 'erc20' }, createdAt: dateISO(20) },
  { id: 'wtx_008', walletId: 'wal_002', customerId: 'cus_002', type: 'DEPOSIT', amountCents: 5000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_1101', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '0011' }, createdAt: dateISO(180) },
  { id: 'wtx_009', walletId: 'wal_002', customerId: 'cus_002', type: 'ADJUSTMENT', amountCents: -800, currency: 'USD', provider: 'STRIPE', providerRef: null, status: 'CONFIRMED', metadata: { reason: 'vault_sync_pro_addon', license_id: 'lic_006' }, createdAt: dateISO(170) },
  { id: 'wtx_010', walletId: 'wal_006', customerId: 'cus_006', type: 'DEPOSIT', amountCents: 15000, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_4410jkl', status: 'CONFIRMED', metadata: { coin: 'USDT', amount_crypto: '150.00', network: 'trc20' }, createdAt: dateISO(40) },
  { id: 'wtx_011', walletId: 'wal_010', customerId: 'cus_010', type: 'DEPOSIT', amountCents: 20000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_2202', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '2022' }, createdAt: dateISO(31) },
  { id: 'wtx_012', walletId: 'wal_001', customerId: 'cus_001', type: 'REFUND', amountCents: -5000, currency: 'USD', provider: 'STRIPE', providerRef: 're_stripe_3303', status: 'CONFIRMED', metadata: { reason: 'duplicate_charge', approved_by: 'usr_admin_002' }, createdAt: dateISO(10) },
  { id: 'wtx_013', walletId: 'wal_007', customerId: 'cus_007', type: 'DEPOSIT', amountCents: 2500, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_3314mno', status: 'PENDING', metadata: { coin: 'BTC', amount_crypto: '0.00024', confirmations: 1, required: 3 }, createdAt: dateISO(0) },
];

export const supportTickets: SupportTicket[] = [
  {
    id: 'tkt_001',
    subject: 'Cannot activate on new laptop — says "max activations reached"',
    customerId: 'cus_001',
    customer: 'Amelia Tan',
    status: 'OPEN',
    priority: 'HIGH',
    updatedAt: dateISO(0),
    createdAt: dateISO(1),
    messages: [
      { from: 'customer', body: 'I just got a new MacBook and the app refuses to activate even though I only have 3 of my 5 seats in use. Help!', at: dateISO(1) },
      { from: 'agent', body: 'Hi Amelia — checking your activations now. Looks like an old laptop (mch_003) was deactivated but a stale heartbeat hadn\u2019t propagated. I forced a heartbeat; you should be clear to activate now.', at: dateISO(0) },
    ],
  },
  {
    id: 'tkt_002',
    subject: 'Crypto deposit not showing up in wallet',
    customerId: 'cus_007',
    customer: 'Grace Okafor',
    status: 'OPEN',
    priority: 'NORMAL',
    updatedAt: dateISO(0),
    createdAt: dateISO(0),
    messages: [
      { from: 'customer', body: 'I sent 0.00024 BTC about an hour ago and my wallet still shows zero. The blockchain explorer says 1 confirmation.', at: dateISO(0) },
    ],
  },
  {
    id: 'tkt_003',
    subject: 'My install was wiped — I think this is a mistake',
    customerId: 'cus_003',
    customer: 'Chen Wei',
    status: 'ESCALATED',
    priority: 'URGENT',
    updatedAt: dateISO(3),
    createdAt: dateISO(4),
    messages: [
      { from: 'customer', body: 'I opened the app this morning and it told me my license was wiped and I needed to re-activate. I have NOT tampered with anything. Please reinstate immediately — I have a deadline.', at: dateISO(4) },
      { from: 'agent', body: 'Hi Chen — your install triggered multiple high-risk tamper signals (signature failure, integrity mismatch, debugger attached). This was escalated to wipe under dual control. If you can confirm a few details about your installation, we can review.', at: dateISO(3) },
      { from: 'customer', body: 'I\u2019m running the official build from your site. The "debugger" might be my anti-cheat software for another game — please check.', at: dateISO(3) },
    ],
  },
  {
    id: 'tkt_004',
    subject: 'Trial expired before I could evaluate',
    customerId: 'cus_004',
    customer: 'Daria Kowalski',
    status: 'RESOLVED',
    priority: 'NORMAL',
    updatedAt: dateISO(3),
    createdAt: dateISO(5),
    messages: [
      { from: 'customer', body: 'I started my 14-day trial but only got to use the app 3 days — work was busy. Can I get an extension?', at: dateISO(5) },
      { from: 'agent', body: 'Done — extended by 3 days as a one-time courtesy. Good luck with the evaluation!', at: dateISO(3) },
    ],
  },
  {
    id: 'tkt_005',
    subject: 'Question about floating license behavior',
    customerId: 'cus_005',
    customer: 'Emir Al-Rashid',
    status: 'OPEN',
    priority: 'LOW',
    updatedAt: dateISO(2),
    createdAt: dateISO(2),
    messages: [
      { from: 'customer', body: 'With 25 seats in our floating pool, what happens when the 26th user tries to launch? Does it queue or refuse?', at: dateISO(2) },
    ],
  },
  {
    id: 'tkt_006',
    subject: 'Suggestion: dark mode for the in-app license panel',
    customerId: 'cus_008',
    customer: 'Hiroshi Sato',
    status: 'RESOLVED',
    priority: 'LOW',
    updatedAt: dateISO(10),
    createdAt: dateISO(15),
    messages: [
      { from: 'customer', body: 'The license panel is bright white even when the rest of the app is dark. Would love consistency.', at: dateISO(15) },
      { from: 'agent', body: 'Good catch — shipped in v3.4.1. Update and you should see it follow the system theme.', at: dateISO(10) },
    ],
  },
];

export const apiKeys: ApiKey[] = [
  { id: 'key_prod_001', name: 'Production server key', prefix: 'aegis_live_', scopes: ['licenses:write', 'machines:write', 'wallet:read'], lastUsedAt: dateISO(0), createdAt: dateISO(120), revoked: false },
  { id: 'key_prod_002', name: 'Webhook signing key', prefix: 'aegis_live_', scopes: ['licenses:read', 'machines:read'], lastUsedAt: dateISO(1), createdAt: dateISO(60), revoked: false },
  { id: 'key_stg_001', name: 'Staging CI key', prefix: 'aegis_test_', scopes: ['licenses:write', 'machines:write'], lastUsedAt: dateISO(3), createdAt: dateISO(45), revoked: false },
  { id: 'key_old_001', name: 'Legacy CLI key (deprecated)', prefix: 'aegis_live_', scopes: ['licenses:read'], lastUsedAt: dateISO(180), createdAt: dateISO(365), revoked: true },
];

export const webhookEndpoints: WebhookEndpoint[] = [
  { id: 'whk_001', url: 'https://hooks.atlas-app.io/aegis', events: ['license.created', 'license.updated', 'license.revoked', 'machine.activated', 'machine.deactivated'], active: true, signingSecret: 'whsec_••••••••••••a3f9', createdAt: dateISO(120) },
  { id: 'whk_002', url: 'https://crm.lecafe.fr/webhooks/aegis', events: ['license.created', 'wallet.credited'], active: true, signingSecret: 'whsec_••••••••••••7b21', createdAt: dateISO(80) },
  { id: 'whk_003', url: 'https://internal.billing-relay.aegis-demo.io/v1', events: ['wallet.credited', 'wallet.refunded'], active: false, signingSecret: 'whsec_••••••••••••2c8d', createdAt: dateISO(200) },
];

// ----- Derived KPIs (always computed from the source data above) -----

export function computeActiveLicenseCount(): number {
  return licenses.filter((l) => l.status === 'ACTIVE' || l.status === 'TRIAL').length;
}

export function computeMachineCount(): number {
  return machines.filter((m) => !m.deactivatedAt).length;
}

export function computeWalletBalance(): number {
  return customers.reduce((sum, c) => sum + c.walletBalanceCents, 0);
}

export function computeMRR(): number {
  // Sum of active subscription licenses, monthly equivalent.
  // For demo: each active SUBSCRIPTION license contributes $49/mo (pro) or $499/mo (enterprise/floating).
  return licenses
    .filter((l) => l.status === 'ACTIVE')
    .reduce((sum, l) => {
      const policy = policies.find((p) => p.id === l.policyId);
      if (!policy) return sum;
      if (policy.type !== 'SUBSCRIPTION' && policy.type !== 'FLOATING') return sum;
      const customer = customers.find((c) => c.id === l.customerId);
      const plan = customer?.plan;
      if (plan === 'enterprise') return sum + 499_00;
      return sum + 49_00;
    }, 0);
}

// ----- 30-day activation series for the overview chart -----
export function computeActivationSeries(): { date: string; count: number }[] {
  // Deterministic pseudo-random so the chart looks alive but stable per render.
  const series: { date: string; count: number }[] = [];
  let seed = 17;
  for (let i = 29; i >= 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const base = 18 + Math.floor((seed / 233280) * 14);
    const weekend = [0, 6].includes(new Date(now - i * day).getDay()) ? -6 : 0;
    series.push({ date: new Date(now - i * day).toISOString().slice(0, 10), count: Math.max(2, base + weekend) });
  }
  return series;
}

export function computeMrrSeries(): { date: string; mrr: number }[] {
  const series: { date: string; mrr: number }[] = [];
  let mrr = computeMRR();
  const todayMrr = mrr;
  for (let i = 11; i >= 0; i--) {
    const factor = 1 - i * 0.018; // gentle growth backwards
    const noise = 1 + (Math.sin(i * 1.3) * 0.02);
    series.push({
      date: new Date(now - i * 30 * day).toISOString().slice(0, 7),
      mrr: Math.round(todayMrr * factor * noise),
    });
  }
  return series;
}

export function computeGeoDistribution(): { country: string; flag: string; count: number }[] {
  const map = new Map<string, { country: string; flag: string; count: number }>();
  for (const m of machines) {
    if (m.deactivatedAt) continue;
    const existing = map.get(m.country) ?? { country: m.country, flag: m.countryFlag, count: 0 };
    existing.count += 1;
    map.set(m.country, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export function computeTamperSeries(): { date: string; count: number }[] {
  const series: { date: string; count: number }[] = [];
  let seed = 31;
  for (let i = 13; i >= 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const base = Math.floor((seed / 233280) * 5);
    series.push({ date: new Date(now - i * day).toISOString().slice(0, 10), count: base });
  }
  return series;
}

// ----- Helper lookups (used by detail drawers) -----
export function customerById(id: string) {
  return customers.find((c) => c.id === id);
}
export function productById(id: string) {
  return products.find((p) => p.id === id);
}
export function policyById(id: string) {
  return policies.find((p) => p.id === id);
}
export function licenseById(id: string) {
  return licenses.find((l) => l.id === id);
}
export function machinesForLicense(licenseId: string) {
  return machines.filter((m) => m.licenseId === licenseId);
}
export function licensesForCustomer(customerId: string) {
  return licenses.filter((l) => l.customerId === customerId);
}
export function walletTransactionsForCustomer(customerId: string) {
  return walletTransactions.filter((w) => w.customerId === customerId);
}
export function commandsForMachine(machineId: string) {
  return deviceCommands.filter((c) => c.machineId === machineId);
}
export function tamperSignalsForMachine(machineId: string) {
  return tamperSignals.filter((t) => t.machineId === machineId);
}
export function auditLogsForTarget(targetType: string, targetId: string) {
  return auditLogs.filter((a) => a.targetType === targetType && a.targetId === targetId);
}
