/**
 * Aegis — Prisma seed script.
 *
 * Per master spec §14 Phase 1: "Migrations apply cleanly; seed produces a
 * usable dev org/user/product."
 *
 * Run with: `bun run db:seed` (or `prisma db seed`)
 *
 * Seeds (mirrors src/lib/mock-data.ts so dev renderings remain consistent):
 *   - 1 organization (Aegis Demo Org)
 *   - 5 users (Owner + Admin + Billing + Support + Readonly)
 *   - 3 products (Atlas Desktop Suite, Orbit Designer, Vault Sync Pro)
 *   - 5 policies (perpetual, subscription, trial, floating, individual)
 *   - 12 customers (across 5 locales for i18n testing)
 *   - 15 licenses (across all states for lifecycle testing)
 *   - 17 machines (across all lock states)
 *   - 5 device commands (LOCK, WIPE_LICENSE, FORCE_HEARTBEAT)
 *   - 6 tamper signals
 *   - 12 audit log entries
 *   - 3 wallets + 13 wallet transactions (Stripe + NOWPayments)
 *   - 6 support tickets with messages
 *   - 4 API keys (1 revoked, 3 active)
 *   - 3 webhook endpoints (1 inactive)
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const now = Date.now();
const day = 86_400_000;
function dateISO(daysAgo: number): Date {
  return new Date(now - daysAgo * day);
}
function iso(daysAgo: number): string {
  return dateISO(daysAgo).toISOString();
}

// Deterministic data — mirrors mock-data.ts verbatim.

const PRODUCTS = [
  { id: 'prd_atlas', name: 'Atlas Desktop Suite', slug: 'atlas' },
  { id: 'prd_orbit', name: 'Orbit Designer', slug: 'orbit' },
  { id: 'prd_vault', name: 'Vault Sync Pro', slug: 'vault' },
];

const POLICIES = [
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
    durationDays: 365,
    maxActivations: 25,
    gracePeriodDays: 7,
    heartbeatHours: 12,
    entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'], limits: { renders_per_month: 5000 } },
  },
  {
    id: 'pol_vault_indiv',
    productId: 'prd_vault',
    name: 'Vault — Individual',
    type: 'SUBSCRIPTION',
    durationDays: 30,
    maxActivations: 2,
    gracePeriodDays: 5,
    heartbeatHours: 72,
    entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] },
  },
];

const CUSTOMERS = [
  { id: 'cus_001', email: 'amelia.tan@studio-nine.co', name: 'Amelia Tan', plan: 'enterprise', stripeCustomerId: 'cus_stripe_001', locale: 'en', createdAt: iso(120), walletBalanceCents: 184500, country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'cus_002', email: 'bruno.marchand@lecafe.fr', name: 'Bruno Marchand', plan: 'pro', stripeCustomerId: 'cus_stripe_002', locale: 'fr', createdAt: iso(180), walletBalanceCents: 4200, country: 'France', countryFlag: '🇫🇷' },
  { id: 'cus_003', email: 'chen.wei@longmarch.cn', name: 'Chen Wei', plan: 'pro', stripeCustomerId: 'cus_stripe_003', locale: 'zh-Hans', createdAt: iso(180), walletBalanceCents: 0, country: 'China', countryFlag: '🇨🇳' },
  { id: 'cus_004', email: 'daria.kowalski@waw.pl', name: 'Daria Kowalski', plan: 'starter', stripeCustomerId: 'cus_stripe_004', locale: 'en', createdAt: iso(8), walletBalanceCents: 9900, country: 'Poland', countryFlag: '🇵🇱' },
  { id: 'cus_005', email: 'emir.alrashid@demo.sa', name: 'Emir Al-Rashid', plan: 'enterprise', stripeCustomerId: 'cus_stripe_005', locale: 'ar', createdAt: iso(95), walletBalanceCents: 75000, country: 'Saudi Arabia', countryFlag: '🇸🇦' },
  { id: 'cus_006', email: 'fedor.ivanov@moscow.ru', name: 'Fedor Ivanov', plan: 'pro', stripeCustomerId: 'cus_stripe_006', locale: 'ru', createdAt: iso(60), walletBalanceCents: 12500, country: 'Russia', countryFlag: '🇷🇺' },
  { id: 'cus_007', email: 'grace.okafor@lagos.io', name: 'Grace Okafor', plan: 'starter', stripeCustomerId: 'cus_stripe_007', locale: 'en', createdAt: iso(35), walletBalanceCents: 0, country: 'Nigeria', countryFlag: '🇳🇬' },
  { id: 'cus_008', email: 'hiroshi.sato@tokyo.jp', name: 'Hiroshi Sato', plan: 'enterprise', stripeCustomerId: 'cus_stripe_008', locale: 'en', createdAt: iso(420), walletBalanceCents: 312000, country: 'Japan', countryFlag: '🇯🇵' },
  { id: 'cus_009', email: 'ines.fontaine@montreal.ca', name: 'Inès Fontaine', plan: 'pro', stripeCustomerId: 'cus_stripe_009', locale: 'fr', createdAt: iso(48), walletBalanceCents: 5500, country: 'Canada', countryFlag: '🇨🇦' },
  { id: 'cus_010', email: 'jana.kruger@berlin.de', name: 'Jana Krüger', plan: 'pro', stripeCustomerId: 'cus_stripe_010', locale: 'en', createdAt: iso(31), walletBalanceCents: 18700, country: 'Germany', countryFlag: '🇩🇪' },
  { id: 'cus_011', email: 'khalid.mansour@doha.qa', name: 'Khalid Mansour', plan: 'enterprise', stripeCustomerId: null, locale: 'ar', createdAt: iso(20), walletBalanceCents: 215000, country: 'Qatar', countryFlag: '🇶🇦' },
  { id: 'cus_012', email: 'liam.murphy@dublin.ie', name: 'Liam Murphy', plan: 'starter', stripeCustomerId: 'cus_stripe_012', locale: 'en', createdAt: iso(1), walletBalanceCents: 2500, country: 'Ireland', countryFlag: '🇮🇪' },
];

const LICENSES = [
  { id: 'lic_001', key: 'AEGIS-7K2P-9XQR-4M1T-VBWZ', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_001', status: 'ACTIVE', issuedAt: iso(120), expiresAt: iso(-245), entitlements: { seats: 5, features: ['pro-export', 'priority-sync', 'team-lib'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwMSJ9.sig' },
  { id: 'lic_002', key: 'AEGIS-3MQ8-2RTY-6KZ9-XDHL', productId: 'prd_atlas', policyId: 'pol_atlas_trial', customerId: 'cus_004', status: 'TRIAL', issuedAt: iso(8), expiresAt: iso(-6), entitlements: { seats: 1, features: ['pro-export'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwMiJ9.sig' },
  { id: 'lic_003', key: 'AEGIS-9F4N-7PWX-3BQC-8RTK', productId: 'prd_atlas', policyId: 'pol_atlas_perp', customerId: 'cus_008', status: 'ACTIVE', issuedAt: iso(420), expiresAt: null, entitlements: { seats: 3, features: ['pro-export', 'offline-mode'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwMyJ9.sig' },
  { id: 'lic_004', key: 'AEGIS-1XBC-5VNM-2LDK-9HQW', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_005', status: 'ACTIVE', issuedAt: iso(95), expiresAt: iso(-270), entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNCJ9.sig' },
  { id: 'lic_005', key: 'AEGIS-6KPR-8TQW-4MNZ-2BJF', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_011', status: 'ACTIVE', issuedAt: iso(20), expiresAt: iso(-10), entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNSJ9.sig' },
  { id: 'lic_006', key: 'AEGIS-4QWX-9LZP-7RBT-3KNY', productId: 'prd_vault', policyId: 'pol_vault_indiv', customerId: 'cus_002', status: 'ACTIVE', issuedAt: iso(180), expiresAt: iso(-5), entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNiJ9.sig' },
  { id: 'lic_007', key: 'AEGIS-8TBC-3XQM-6VWZ-5PRK', productId: 'prd_vault', policyId: 'pol_vault_indiv', customerId: 'cus_009', status: 'ACTIVE', issuedAt: iso(48), expiresAt: iso(-17), entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwNyJ9.sig' },
  { id: 'lic_008', key: 'AEGIS-2KPQ-7RZT-9LXC-4MNV', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_006', status: 'SUSPENDED', issuedAt: iso(60), expiresAt: iso(-305), entitlements: { seats: 5, features: ['pro-export', 'priority-sync'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwOCJ9.sig' },
  { id: 'lic_009', key: 'AEGIS-5MNK-1PQR-8WZL-3TBC', productId: 'prd_atlas', policyId: 'pol_atlas_trial', customerId: 'cus_007', status: 'EXPIRED', issuedAt: iso(35), expiresAt: iso(21), entitlements: { seats: 1, features: ['pro-export'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAwOSJ9.sig' },
  { id: 'lic_010', key: 'AEGIS-7WZP-3KBC-9XRT-6MNV', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_010', status: 'ACTIVE', issuedAt: iso(31), expiresAt: iso(-1), entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMCJ9.sig' },
  { id: 'lic_011', key: 'AEGIS-9QRT-4WZL-7MBC-2XNP', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_003', status: 'BANNED', issuedAt: iso(180), expiresAt: iso(-185), entitlements: { seats: 5, features: ['pro-export', 'priority-sync'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMSJ9.sig' },
  { id: 'lic_012', key: 'AEGIS-1LZP-6MRT-3WBC-8KQV', productId: 'prd_vault', policyId: 'pol_vault_indiv', customerId: 'cus_012', status: 'PENDING', issuedAt: iso(1), expiresAt: iso(-29), entitlements: { seats: 2, features: ['end-to-end-encrypt'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMiJ9.sig' },
  { id: 'lic_013', key: 'AEGIS-3BCR-8WZM-5LQX-9KNP', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_008', status: 'REVOKED', issuedAt: iso(500), expiresAt: iso(60), entitlements: { seats: 5, features: ['pro-export'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxMyJ9.sig' },
  { id: 'lic_014', key: 'AEGIS-6RTW-2ZNP-9BKM-4LQX', productId: 'prd_atlas', policyId: 'pol_atlas_pro', customerId: 'cus_001', status: 'ACTIVE', issuedAt: iso(15), expiresAt: iso(-350), entitlements: { seats: 5, features: ['pro-export', 'priority-sync', 'team-lib'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxNCJ9.sig' },
  { id: 'lic_015', key: 'AEGIS-8KMZ-5LQX-3WNP-7BRT', productId: 'prd_orbit', policyId: 'pol_orbit_team', customerId: 'cus_005', status: 'ACTIVE', issuedAt: iso(12), expiresAt: iso(-18), entitlements: { seats: 25, features: ['floating-pool'] }, certificate: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5hZWdpcy5kZW1vLmlvIiwic3ViIjoibGljXzAxNSJ9.sig' },
];

const MACHINES = [
  { id: 'mch_001', licenseId: 'lic_001', fingerprint: 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6…', name: 'AMELIA-MBP-14', os: 'macOS 15.2', appVersion: '3.4.1', activatedAt: iso(118), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_002', licenseId: 'lic_001', fingerprint: 'sha256:3b7d8a2c9e1f5a6b4c8d2e3f7a9b1c5d6e8f2a4b7c9d3e1f6a8b…', name: 'AMELIA-STUDIO', os: 'Windows 11 Pro', appVersion: '3.4.1', activatedAt: iso(115), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_003', licenseId: 'lic_001', fingerprint: 'sha256:5e8a1c4b7d2f3a9e6b8c1d4f7a2e5b9c3d6a8f1e4b7c2d5a9e…', name: 'AMELIA-LAPTOP', os: 'Ubuntu 24.04 LTS', appVersion: '3.4.0', activatedAt: iso(60), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_004', licenseId: 'lic_002', fingerprint: 'sha256:7a3b9c5e1d8f2a4b6c9e3d7a1f5b8c2e6a9d4f7b1c3e5a8d2…', name: 'DARIA-PC', os: 'Windows 11 Home', appVersion: '3.4.1', activatedAt: iso(8), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Poland', countryFlag: '🇵🇱' },
  { id: 'mch_005', licenseId: 'lic_003', fingerprint: 'sha256:9c2e6a8b1d4f7c3e5a9b2d6f1c8a4e7b3d5a9c2e6f8b1d4a7…', name: 'HIROSHI-WORKSTATION', os: 'macOS 15.2', appVersion: '3.4.1', activatedAt: iso(420), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Japan', countryFlag: '🇯🇵' },
  { id: 'mch_006', licenseId: 'lic_003', fingerprint: 'sha256:4b7a1c9e3d6f8a2c5b9e1d4f7a3c6b8a2e5d9c1f4b7a3e6d8…', name: 'HIROSHI-PORTABLE', os: 'Windows 11 Pro', appVersion: '3.4.1', activatedAt: iso(415), lastSeenAt: iso(2), deactivatedAt: null, lockState: 'NORMAL', country: 'Japan', countryFlag: '🇯🇵' },
  { id: 'mch_007', licenseId: 'lic_004', fingerprint: 'sha256:2c5b8a1e4d7f3a9b6c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3…', name: 'EMIR-DESKTOP-SA', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: iso(90), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Saudi Arabia', countryFlag: '🇸🇦' },
  { id: 'mch_008', licenseId: 'lic_004', fingerprint: 'sha256:8d3a5c9e1b6f4a2c7e5d8b1a3f6c9e2b5d8a1f4c7e3b6a9d2…', name: 'EMIR-LAPTOP-SA', os: 'macOS 15.1', appVersion: '2.8.4', activatedAt: iso(85), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'WARNED', country: 'Saudi Arabia', countryFlag: '🇸🇦' },
  { id: 'mch_009', licenseId: 'lic_005', fingerprint: 'sha256:6e1c4b8a3d7f2a9c5e1b4d8a6f3c9e2b5a8d1f4c7e3b6a9d2…', name: 'KHALID-WORKSTATION', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: iso(18), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Qatar', countryFlag: '🇶🇦' },
  { id: 'mch_010', licenseId: 'lic_006', fingerprint: 'sha256:1a4d7b2e5c8f3a6b9d1c4e7a2f5b8c3e6a9d2f5b8c1e4a7d3…', name: 'BRUNO-MBP', os: 'macOS 15.2', appVersion: '1.9.2', activatedAt: iso(180), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'France', countryFlag: '🇫🇷' },
  { id: 'mch_011', licenseId: 'lic_006', fingerprint: 'sha256:3c6a9b2e5d8f1a4c7b3e6a9d2f5b8c1e4a7d3f6b9c2e5a8d1…', name: 'BRUNO-IPAD', os: 'iPadOS 18.2', appVersion: '1.9.2', activatedAt: iso(170), lastSeenAt: iso(15), deactivatedAt: null, lockState: 'NORMAL', country: 'France', countryFlag: '🇫🇷' },
  { id: 'mch_012', licenseId: 'lic_007', fingerprint: 'sha256:9b2e5c8a1d4f7a3b6c9e2d5a8f1c4b7e3a6d9c2f5b8a1e4d7…', name: 'INES-MACBOOK', os: 'macOS 15.0', appVersion: '1.9.2', activatedAt: iso(48), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Canada', countryFlag: '🇨🇦' },
  { id: 'mch_013', licenseId: 'lic_008', fingerprint: 'sha256:5d8a3c6b9e2f1a4c7b3e6d8a1f5b9c2e7a4d3f6b8c1e5a9d2…', name: 'FEDOR-PC', os: 'Windows 11 Pro', appVersion: '3.4.0', activatedAt: iso(55), lastSeenAt: iso(20), deactivatedAt: null, lockState: 'LOCKED', country: 'Russia', countryFlag: '🇷🇺' },
  { id: 'mch_014', licenseId: 'lic_010', fingerprint: 'sha256:2f5b8c1e4a7d3a6b9c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3…', name: 'JANA-DESKTOP', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: iso(30), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Germany', countryFlag: '🇩🇪' },
  { id: 'mch_015', licenseId: 'lic_011', fingerprint: 'sha256:7c3e6a9d2f5b8c1e4a7d3a6b9c2e5d8a1f4b7c3e6a9d2f5b8…', name: 'CHEN-CRACKED-PC', os: 'Windows 11 Pro', appVersion: '3.4.1-patched', activatedAt: iso(170), lastSeenAt: iso(3), deactivatedAt: null, lockState: 'WIPED', country: 'China', countryFlag: '🇨🇳' },
  { id: 'mch_016', licenseId: 'lic_014', fingerprint: 'sha256:4a7d3f6b9c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3f6b9c2e5d…', name: 'AMELIA-TRAVEL', os: 'macOS 15.2', appVersion: '3.4.1', activatedAt: iso(14), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Singapore', countryFlag: '🇸🇬' },
  { id: 'mch_017', licenseId: 'lic_015', fingerprint: 'sha256:6b9c2e5d8a1f4b7c3e6a9d2f5b8c1e4a7d3f6b9c2e5d8a1f4…', name: 'EMIR-RENDER-01', os: 'Windows 11 Pro', appVersion: '2.8.4', activatedAt: iso(11), lastSeenAt: iso(0), deactivatedAt: null, lockState: 'NORMAL', country: 'Saudi Arabia', countryFlag: '🇸🇦' },
];

const DEVICE_COMMANDS = [
  { id: 'cmd_001', machineId: 'mch_013', type: 'LOCK', reason: 'payment_failed', issuedByUserId: 'usr_billing_bot', issuedByName: 'billing-automation', requiresDualControl: false, approvedByUserId: null, approvedByName: null, issuedAt: iso(20), acknowledgedAt: iso(19), status: 'ACKNOWLEDGED', metadata: null },
  { id: 'cmd_002', machineId: 'mch_015', type: 'WIPE_LICENSE', reason: 'tamper_confirmed:integrity_mismatch+signature_failure', issuedByUserId: 'usr_owner_001', issuedByName: 'Avery Chen', requiresDualControl: true, approvedByUserId: 'usr_admin_002', approvedByName: 'Priya Subramanian', issuedAt: iso(3), acknowledgedAt: iso(3), status: 'ACKNOWLEDGED', metadata: null },
  { id: 'cmd_003', machineId: 'mch_008', type: 'LOCK', reason: 'high_risk_tamper_signal', issuedByUserId: 'usr_admin_002', issuedByName: 'Priya Subramanian', requiresDualControl: false, approvedByUserId: null, approvedByName: null, issuedAt: iso(2), acknowledgedAt: null, status: 'PENDING', metadata: null },
  { id: 'cmd_004', machineId: 'mch_006', type: 'FORCE_HEARTBEAT', reason: 'stale_heartbeat', issuedByUserId: 'usr_support_003', issuedByName: 'Marcus Webb', requiresDualControl: false, approvedByUserId: null, approvedByName: null, issuedAt: iso(2), acknowledgedAt: iso(1), status: 'ACKNOWLEDGED', metadata: null },
  { id: 'cmd_005', machineId: 'mch_015', type: 'LOCK', reason: 'pre_wipe_escalation_step', issuedByUserId: 'usr_admin_002', issuedByName: 'Priya Subramanian', requiresDualControl: false, approvedByUserId: null, approvedByName: null, issuedAt: iso(5), acknowledgedAt: iso(5), status: 'ACKNOWLEDGED', metadata: null },
];

const TAMPER_SIGNALS = [
  { id: 'tsg_001', machineId: 'mch_015', signalType: 'signature_failure', riskScore: 95, metadata: { expected_key: 'aegis_pk_v1', provided_key: 'unknown', cert_serial: 'lic_011' }, createdAt: iso(5) },
  { id: 'tsg_002', machineId: 'mch_015', signalType: 'integrity_mismatch', riskScore: 92, metadata: { sdk_hash_expected: 'sha256:4b7c…', sdk_hash_observed: 'sha256:9e2f…' }, createdAt: iso(5) },
  { id: 'tsg_003', machineId: 'mch_015', signalType: 'debugger_detected', riskScore: 70, metadata: { process: 'x64dbg.exe', pid: 4821 }, createdAt: iso(4) },
  { id: 'tsg_004', machineId: 'mch_008', signalType: 'clock_rollback', riskScore: 45, metadata: { jumped_back_minutes: 720 }, createdAt: iso(2) },
  { id: 'tsg_005', machineId: 'mch_013', signalType: 'fingerprint_fanout', riskScore: 35, metadata: { distinct_fps_24h: 4, license_max_seats: 5 }, createdAt: iso(18) },
  { id: 'tsg_006', machineId: 'mch_015', signalType: 'fingerprint_fanout', riskScore: 88, metadata: { distinct_fps_24h: 12, license_max_seats: 5 }, createdAt: iso(4) },
];

const AUDIT_LOGS = [
  { id: 'aud_001', actorId: 'usr_owner_001', actorName: 'Avery Chen', action: 'license.issue', targetType: 'License', targetId: 'lic_012', targetLabel: 'AEGIS-1LZP-6MRT-3WBC-8KQV', ip: '203.0.113.42', metadata: { policy: 'pol_vault_indiv', customer: 'cus_012' }, createdAt: iso(1) },
  { id: 'aud_002', actorId: 'usr_admin_002', actorName: 'Priya Subramanian', action: 'machine.lock', targetType: 'Machine', targetId: 'mch_008', targetLabel: 'EMIR-LAPTOP-SA', ip: '203.0.113.43', metadata: { reason: 'high_risk_tamper_signal', command_id: 'cmd_003' }, createdAt: iso(2) },
  { id: 'aud_003', actorId: 'usr_owner_001', actorName: 'Avery Chen', action: 'machine.wipe', targetType: 'Machine', targetId: 'mch_015', targetLabel: 'CHEN-CRACKED-PC', ip: '203.0.113.42', metadata: { reason: 'tamper_confirmed', command_id: 'cmd_002', dual_control: true, approved_by: 'usr_admin_002' }, createdAt: iso(3) },
  { id: 'aud_004', actorId: 'usr_billing_bot', actorName: 'billing-automation', action: 'license.suspend', targetType: 'License', targetId: 'lic_008', targetLabel: 'AEGIS-2KPQ-7RZT-9LXC-4MNV', ip: null, metadata: { reason: 'stripe_invoice_payment_failed', invoice: 'in_stripe_4452' }, createdAt: iso(20) },
  { id: 'aud_005', actorId: 'usr_support_003', actorName: 'Marcus Webb', action: 'license.extend', targetType: 'License', targetId: 'lic_007', targetLabel: 'AEGIS-8TBC-3XQM-6VWZ-5PRK', ip: '203.0.113.45', metadata: { days: 14, reason: 'customer_support' }, createdAt: iso(2) },
  { id: 'aud_006', actorId: 'usr_owner_001', actorName: 'Avery Chen', action: 'apikey.create', targetType: 'ApiKey', targetId: 'key_prod_001', targetLabel: 'Production server key', ip: '203.0.113.42', metadata: { scopes: ['licenses:write', 'machines:write'] }, createdAt: iso(8) },
  { id: 'aud_007', actorId: 'usr_admin_002', actorName: 'Priya Subramanian', action: 'customer.impersonate', targetType: 'Customer', targetId: 'cus_004', targetLabel: 'Daria Kowalski', ip: '203.0.113.43', metadata: { duration_minutes: 15, reason: 'support_assist' }, createdAt: iso(4) },
  { id: 'aud_008', actorId: 'usr_billing_bot', actorName: 'billing-automation', action: 'wallet.credit', targetType: 'WalletTransaction', targetId: 'wtx_091', targetLabel: 'NOWPayments deposit 0.0124 BTC', ip: null, metadata: { amount_cents: 31200, provider: 'NOWPAYMENTS', provider_ref: 'npay_8821abc' }, createdAt: iso(6) },
  { id: 'aud_009', actorId: 'usr_owner_001', actorName: 'Avery Chen', action: 'policy.update', targetType: 'Policy', targetId: 'pol_orbit_team', targetLabel: 'Orbit — Team Floating', ip: '203.0.113.42', metadata: { field: 'maxActivations', from: 20, to: 25 }, createdAt: iso(15) },
  { id: 'aud_010', actorId: 'usr_admin_002', actorName: 'Priya Subramanian', action: 'webhook.create', targetType: 'WebhookEndpoint', targetId: 'whk_003', targetLabel: 'https://hooks.atlas-app.io/aegis', ip: '203.0.113.43', metadata: { events: ['license.created', 'machine.activated'] }, createdAt: iso(30) },
  { id: 'aud_011', actorId: 'usr_owner_001', actorName: 'Avery Chen', action: 'license.revoke', targetType: 'License', targetId: 'lic_013', targetLabel: 'AEGIS-3BCR-8WZM-5LQX-9KNP', ip: '203.0.113.42', metadata: { reason: 'chargeback_fraud' }, createdAt: iso(60) },
  { id: 'aud_012', actorId: 'usr_support_003', actorName: 'Marcus Webb', action: 'ticket.resolve', targetType: 'SupportTicket', targetId: 'tkt_004', targetLabel: 'Activation limit reached', ip: '203.0.113.45', metadata: { resolution: 'extended_grace_3_days' }, createdAt: iso(3) },
];

const WALLETS = [
  { id: 'wal_001', customerId: 'cus_001', balanceCents: 184500, currency: 'USD' },
  { id: 'wal_002', customerId: 'cus_002', balanceCents: 4200, currency: 'USD' },
  { id: 'wal_005', customerId: 'cus_005', balanceCents: 75000, currency: 'USD' },
  { id: 'wal_006', customerId: 'cus_006', balanceCents: 12500, currency: 'USD' },
  { id: 'wal_007', customerId: 'cus_007', balanceCents: 0, currency: 'USD' },
  { id: 'wal_008', customerId: 'cus_008', balanceCents: 312000, currency: 'USD' },
  { id: 'wal_010', customerId: 'cus_010', balanceCents: 18700, currency: 'USD' },
  { id: 'wal_011', customerId: 'cus_011', balanceCents: 215000, currency: 'USD' },
  { id: 'wal_012', customerId: 'cus_012', balanceCents: 2500, currency: 'USD' },
];

const WALLET_TRANSACTIONS = [
  { id: 'wtx_001', walletId: 'wal_001', customerId: 'cus_001', type: 'DEPOSIT', amountCents: 50000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_8841', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '4242' }, createdAt: iso(120) },
  { id: 'wtx_002', walletId: 'wal_001', customerId: 'cus_001', type: 'DEPOSIT', amountCents: 31200, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_8821abc', status: 'CONFIRMED', metadata: { coin: 'BTC', amount_crypto: '0.0124', confirmations: 3 }, createdAt: iso(6) },
  { id: 'wtx_003', walletId: 'wal_001', customerId: 'cus_001', type: 'ADJUSTMENT', amountCents: -2500, currency: 'USD', provider: 'STRIPE', providerRef: null, status: 'CONFIRMED', metadata: { reason: 'seat_add_on_30days', license_id: 'lic_014' }, createdAt: iso(15) },
  { id: 'wtx_004', walletId: 'wal_005', customerId: 'cus_005', type: 'DEPOSIT', amountCents: 75000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_9012', status: 'CONFIRMED', metadata: { card_brand: 'mc', last4: '5300' }, createdAt: iso(95) },
  { id: 'wtx_005', walletId: 'wal_008', customerId: 'cus_008', type: 'DEPOSIT', amountCents: 250000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_9933', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '1881' }, createdAt: iso(420) },
  { id: 'wtx_006', walletId: 'wal_008', customerId: 'cus_008', type: 'DEPOSIT', amountCents: 62000, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_7741def', status: 'CONFIRMED', metadata: { coin: 'USDT', amount_crypto: '620.00', network: 'trc20' }, createdAt: iso(60) },
  { id: 'wtx_007', walletId: 'wal_011', customerId: 'cus_011', type: 'DEPOSIT', amountCents: 215000, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_5523ghi', status: 'CONFIRMED', metadata: { coin: 'ETH', amount_crypto: '0.0715', network: 'erc20' }, createdAt: iso(20) },
  { id: 'wtx_008', walletId: 'wal_002', customerId: 'cus_002', type: 'DEPOSIT', amountCents: 5000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_1101', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '0011' }, createdAt: iso(180) },
  { id: 'wtx_009', walletId: 'wal_002', customerId: 'cus_002', type: 'ADJUSTMENT', amountCents: -800, currency: 'USD', provider: 'STRIPE', providerRef: null, status: 'CONFIRMED', metadata: { reason: 'vault_sync_pro_addon', license_id: 'lic_006' }, createdAt: iso(170) },
  { id: 'wtx_010', walletId: 'wal_006', customerId: 'cus_006', type: 'DEPOSIT', amountCents: 15000, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_4410jkl', status: 'CONFIRMED', metadata: { coin: 'USDT', amount_crypto: '150.00', network: 'trc20' }, createdAt: iso(40) },
  { id: 'wtx_011', walletId: 'wal_010', customerId: 'cus_010', type: 'DEPOSIT', amountCents: 20000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_2202', status: 'CONFIRMED', metadata: { card_brand: 'visa', last4: '2022' }, createdAt: iso(31) },
  { id: 'wtx_012', walletId: 'wal_001', customerId: 'cus_001', type: 'REFUND', amountCents: -5000, currency: 'USD', provider: 'STRIPE', providerRef: 're_stripe_3303', status: 'CONFIRMED', metadata: { reason: 'duplicate_charge', approved_by: 'usr_admin_002' }, createdAt: iso(10) },
  { id: 'wtx_013', walletId: 'wal_007', customerId: 'cus_007', type: 'DEPOSIT', amountCents: 2500, currency: 'USD', provider: 'NOWPAYMENTS', providerRef: 'npay_3314mno', status: 'PENDING', metadata: { coin: 'BTC', amount_crypto: '0.00024', confirmations: 1, required: 3 }, createdAt: iso(0) },
];

const SUPPORT_TICKETS = [
  {
    id: 'tkt_001', customerId: 'cus_001', customerName: 'Amelia Tan', subject: 'Cannot activate on new laptop — says "max activations reached"', status: 'OPEN', priority: 'HIGH', createdAt: iso(1), updatedAt: iso(0),
    messages: [
      { from: 'customer', body: 'I just got a new MacBook and the app refuses to activate even though I only have 3 of my 5 seats in use. Help!', at: iso(1) },
      { from: 'agent', body: 'Hi Amelia — checking your activations now. Looks like an old laptop (mch_003) was deactivated but a stale heartbeat hadn’t propagated. I forced a heartbeat; you should be clear to activate now.', at: iso(0) },
    ],
  },
  {
    id: 'tkt_002', customerId: 'cus_007', customerName: 'Grace Okafor', subject: 'Crypto deposit not showing up in wallet', status: 'OPEN', priority: 'NORMAL', createdAt: iso(0), updatedAt: iso(0),
    messages: [
      { from: 'customer', body: 'I sent 0.00024 BTC about an hour ago and my wallet still shows zero. The blockchain explorer says 1 confirmation.', at: iso(0) },
    ],
  },
  {
    id: 'tkt_003', customerId: 'cus_003', customerName: 'Chen Wei', subject: 'My install was wiped — I think this is a mistake', status: 'ESCALATED', priority: 'URGENT', createdAt: iso(4), updatedAt: iso(3),
    messages: [
      { from: 'customer', body: 'I opened the app this morning and it told me my license was wiped and I needed to re-activate. I have NOT tampered with anything. Please reinstate immediately — I have a deadline.', at: iso(4) },
      { from: 'agent', body: 'Hi Chen — your install triggered multiple high-risk tamper signals (signature failure, integrity mismatch, debugger attached). This was escalated to wipe under dual control. If you can confirm a few details about your installation, we can review.', at: iso(3) },
      { from: 'customer', body: 'I’m running the official build from your site. The "debugger" might be my anti-cheat software for another game — please check.', at: iso(3) },
    ],
  },
  {
    id: 'tkt_004', customerId: 'cus_004', customerName: 'Daria Kowalski', subject: 'Trial expired before I could evaluate', status: 'RESOLVED', priority: 'NORMAL', createdAt: iso(5), updatedAt: iso(3),
    messages: [
      { from: 'customer', body: 'I started my 14-day trial but only got to use the app 3 days — work was busy. Can I get an extension?', at: iso(5) },
      { from: 'agent', body: 'Done — extended by 3 days as a one-time courtesy. Good luck with the evaluation!', at: iso(3) },
    ],
  },
  {
    id: 'tkt_005', customerId: 'cus_005', customerName: 'Emir Al-Rashid', subject: 'Question about floating license behavior', status: 'OPEN', priority: 'LOW', createdAt: iso(2), updatedAt: iso(2),
    messages: [
      { from: 'customer', body: 'With 25 seats in our floating pool, what happens when the 26th user tries to launch? Does it queue or refuse?', at: iso(2) },
    ],
  },
  {
    id: 'tkt_006', customerId: 'cus_008', customerName: 'Hiroshi Sato', subject: 'Suggestion: dark mode for the in-app license panel', status: 'RESOLVED', priority: 'LOW', createdAt: iso(15), updatedAt: iso(10),
    messages: [
      { from: 'customer', body: 'The license panel is bright white even when the rest of the app is dark. Would love consistency.', at: iso(15) },
      { from: 'agent', body: 'Good catch — shipped in v3.4.1. Update and you should see it follow the system theme.', at: iso(10) },
    ],
  },
];

const API_KEYS = [
  { id: 'key_prod_001', name: 'Production server key', keyHash: 'demo_hash_key_prod_001', keyPrefix: 'aegis_live_', scopes: 'licenses:write,machines:write,wallet:read', lastUsedAt: iso(0), createdAt: iso(120), revoked: false, revokedAt: null },
  { id: 'key_prod_002', name: 'Webhook signing key', keyHash: 'demo_hash_key_prod_002', keyPrefix: 'aegis_live_', scopes: 'licenses:read,machines:read', lastUsedAt: iso(1), createdAt: iso(60), revoked: false, revokedAt: null },
  { id: 'key_stg_001', name: 'Staging CI key', keyHash: 'demo_hash_key_stg_001', keyPrefix: 'aegis_test_', scopes: 'licenses:write,machines:write', lastUsedAt: iso(3), createdAt: iso(45), revoked: false, revokedAt: null },
  { id: 'key_old_001', name: 'Legacy CLI key (deprecated)', keyHash: 'demo_hash_key_old_001', keyPrefix: 'aegis_live_', scopes: 'licenses:read', lastUsedAt: iso(180), createdAt: iso(365), revoked: true, revokedAt: iso(180) },
];

const WEBHOOK_ENDPOINTS = [
  { id: 'whk_001', url: 'https://hooks.atlas-app.io/aegis', events: 'license.created,license.updated,license.revoked,machine.activated,machine.deactivated', signingSecret: 'whsec_demo_a3f9', active: true, createdAt: iso(120) },
  { id: 'whk_002', url: 'https://crm.lecafe.fr/webhooks/aegis', events: 'license.created,wallet.credited', signingSecret: 'whsec_demo_7b21', active: true, createdAt: iso(80) },
  { id: 'whk_003', url: 'https://internal.billing-relay.aegis-demo.io/v1', events: 'wallet.credited,wallet.refunded', signingSecret: 'whsec_demo_2c8d', active: false, createdAt: iso(200) },
];

const USERS = [
  { id: 'usr_owner_001', email: 'owner@aegis-demo.io', name: 'Avery Chen', role: 'OWNER', passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$<demo_owner>', mfaEnabled: true, totpSecret: null, currentChallenge: null, locale: 'en' },
  { id: 'usr_admin_002', email: 'admin@aegis-demo.io', name: 'Priya Subramanian', role: 'ADMIN', passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$<demo_admin>', mfaEnabled: true, totpSecret: null, currentChallenge: null, locale: 'en' },
  { id: 'usr_billing_001', email: 'billing@aegis-demo.io', name: 'Sven Lindqvist', role: 'BILLING', passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$<demo_billing>', mfaEnabled: false, totpSecret: null, currentChallenge: null, locale: 'en' },
  { id: 'usr_support_003', email: 'support@aegis-demo.io', name: 'Marcus Webb', role: 'SUPPORT', passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$<demo_support>', mfaEnabled: false, totpSecret: null, currentChallenge: null, locale: 'en' },
  { id: 'usr_billing_bot', email: 'billing-bot@aegis-demo.io', name: 'billing-automation', role: 'BILLING', passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$<demo_bot>', mfaEnabled: false, totpSecret: null, currentChallenge: null, locale: 'en' },
];

async function main() {
  console.log('🌱 Seeding Aegis database…');

  // ── Organization ──────────────────────────────────────────────────────
  const org = await prisma.organization.upsert({
    where: { slug: 'aegis-demo' },
    update: { name: 'Aegis Demo Org', plan: 'enterprise' },
    create: {
      id: 'org_aegis_demo',
      name: 'Aegis Demo Org',
      slug: 'aegis-demo',
      plan: 'enterprise',
    },
  });
  console.log(`  ✓ Organization: ${org.name}`);

  // ── Users ─────────────────────────────────────────────────────────────
  for (const u of USERS) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        id: u.id,
        organizationId: org.id,
        email: u.email,
        passwordHash: u.passwordHash,
        role: u.role,
        mfaEnabled: u.mfaEnabled,
        locale: u.locale,
      },
    });
  }
  console.log(`  ✓ Users: ${USERS.length}`);

  // ── Products ──────────────────────────────────────────────────────────
  for (const p of PRODUCTS) {
    await prisma.product.upsert({
      where: { id: p.id },
      update: { name: p.name, slug: p.slug, organizationId: org.id },
      create: { ...p, organizationId: org.id },
    });
  }
  console.log(`  ✓ Products: ${PRODUCTS.length}`);

  // ── Policies ──────────────────────────────────────────────────────────
  for (const p of POLICIES) {
    await prisma.policy.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id,
        productId: p.productId,
        name: p.name,
        type: p.type,
        durationDays: p.durationDays,
        maxActivations: p.maxActivations,
        gracePeriodDays: p.gracePeriodDays,
        heartbeatHours: p.heartbeatHours,
        entitlements: JSON.stringify(p.entitlements),
      },
    });
  }
  console.log(`  ✓ Policies: ${POLICIES.length}`);

  // ── Customers ─────────────────────────────────────────────────────────
  for (const c of CUSTOMERS) {
    await prisma.customer.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        organizationId: org.id,
        email: c.email,
        name: c.name,
        plan: c.plan,
        stripeCustomerId: c.stripeCustomerId,
        locale: c.locale,
        country: c.country,
        countryFlag: c.countryFlag,
        walletBalanceCents: c.walletBalanceCents,
        createdAt: new Date(c.createdAt),
      },
    });
  }
  console.log(`  ✓ Customers: ${CUSTOMERS.length}`);

  // ── Licenses ──────────────────────────────────────────────────────────
  for (const l of LICENSES) {
    await prisma.license.upsert({
      where: { id: l.id },
      update: {},
      create: {
        id: l.id,
        key: l.key,
        productId: l.productId,
        policyId: l.policyId,
        customerId: l.customerId,
        status: l.status,
        issuedAt: new Date(l.issuedAt),
        expiresAt: l.expiresAt ? new Date(l.expiresAt) : null,
        entitlements: JSON.stringify(l.entitlements),
        certificate: l.certificate,
      },
    });
  }
  console.log(`  ✓ Licenses: ${LICENSES.length}`);

  // ── Machines ──────────────────────────────────────────────────────────
  for (const m of MACHINES) {
    await prisma.machine.upsert({
      where: { id: m.id },
      update: {},
      create: {
        id: m.id,
        licenseId: m.licenseId,
        fingerprint: m.fingerprint,
        name: m.name,
        os: m.os,
        appVersion: m.appVersion,
        country: m.country,
        countryFlag: m.countryFlag,
        activatedAt: new Date(m.activatedAt),
        lastSeenAt: new Date(m.lastSeenAt),
        deactivatedAt: m.deactivatedAt ? new Date(m.deactivatedAt) : null,
        lockState: m.lockState,
      },
    });
  }
  console.log(`  ✓ Machines: ${MACHINES.length}`);

  // ── Device Commands ───────────────────────────────────────────────────
  for (const c of DEVICE_COMMANDS) {
    await prisma.deviceCommand.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        machineId: c.machineId,
        type: c.type,
        reason: c.reason,
        issuedByUserId: c.issuedByUserId,
        issuedByName: c.issuedByName,
        requiresDualControl: c.requiresDualControl,
        approvedByUserId: c.approvedByUserId,
        approvedByName: c.approvedByName,
        issuedAt: new Date(c.issuedAt),
        acknowledgedAt: c.acknowledgedAt ? new Date(c.acknowledgedAt) : null,
        status: c.status,
        metadata: c.metadata,
      },
    });
  }
  console.log(`  ✓ Device Commands: ${DEVICE_COMMANDS.length}`);

  // ── Tamper Signals ────────────────────────────────────────────────────
  for (const t of TAMPER_SIGNALS) {
    await prisma.tamperSignal.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        machineId: t.machineId,
        signalType: t.signalType,
        riskScore: t.riskScore,
        metadata: JSON.stringify(t.metadata),
        createdAt: new Date(t.createdAt),
      },
    });
  }
  console.log(`  ✓ Tamper Signals: ${TAMPER_SIGNALS.length}`);

  // ── Wallets ───────────────────────────────────────────────────────────
  for (const w of WALLETS) {
    await prisma.wallet.upsert({
      where: { customerId: w.customerId },
      update: {},
      create: {
        id: w.id,
        customerId: w.customerId,
        balanceCents: w.balanceCents,
        currency: w.currency,
      },
    });
  }
  console.log(`  ✓ Wallets: ${WALLETS.length}`);

  // ── Wallet Transactions ───────────────────────────────────────────────
  for (const t of WALLET_TRANSACTIONS) {
    await prisma.walletTransaction.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        walletId: t.walletId,
        customerId: t.customerId,
        type: t.type,
        amountCents: t.amountCents,
        currency: t.currency,
        provider: t.provider,
        providerRef: t.providerRef,
        status: t.status,
        metadata: JSON.stringify(t.metadata),
        createdAt: new Date(t.createdAt),
      },
    });
  }
  console.log(`  ✓ Wallet Transactions: ${WALLET_TRANSACTIONS.length}`);

  // ── Support Tickets ───────────────────────────────────────────────────
  for (const t of SUPPORT_TICKETS) {
    await prisma.supportTicket.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        customerId: t.customerId,
        customerName: t.customerName,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        messages: JSON.stringify(t.messages),
        createdAt: new Date(t.createdAt),
        updatedAt: new Date(t.updatedAt),
      },
    });
  }
  console.log(`  ✓ Support Tickets: ${SUPPORT_TICKETS.length}`);

  // ── API Keys ──────────────────────────────────────────────────────────
  for (const k of API_KEYS) {
    await prisma.apiKey.upsert({
      where: { id: k.id },
      update: {},
      create: {
        id: k.id,
        organizationId: org.id,
        name: k.name,
        keyHash: k.keyHash,
        keyPrefix: k.keyPrefix,
        scopes: k.scopes,
        lastUsedAt: k.lastUsedAt ? new Date(k.lastUsedAt) : null,
        revokedAt: k.revokedAt ? new Date(k.revokedAt) : null,
        revoked: k.revoked,
        createdAt: new Date(k.createdAt),
      },
    });
  }
  console.log(`  ✓ API Keys: ${API_KEYS.length}`);

  // ── Webhook Endpoints ─────────────────────────────────────────────────
  for (const w of WEBHOOK_ENDPOINTS) {
    await prisma.webhookEndpoint.upsert({
      where: { id: w.id },
      update: {},
      create: {
        id: w.id,
        organizationId: org.id,
        url: w.url,
        events: w.events,
        signingSecret: w.signingSecret,
        active: w.active,
        createdAt: new Date(w.createdAt),
      },
    });
  }
  console.log(`  ✓ Webhook Endpoints: ${WEBHOOK_ENDPOINTS.length}`);

  // ── Audit Logs ────────────────────────────────────────────────────────
  // Audit logs are append-only; delete existing then re-seed for determinism.
  await prisma.auditLog.deleteMany({});
  for (const a of AUDIT_LOGS) {
    await prisma.auditLog.create({
      data: {
        id: a.id,
        organizationId: org.id,
        actorId: a.actorId,
        actorName: a.actorName,
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId,
        targetLabel: a.targetLabel,
        ip: a.ip,
        metadata: JSON.stringify(a.metadata),
        createdAt: new Date(a.createdAt),
      },
    });
  }
  console.log(`  ✓ Audit Logs: ${AUDIT_LOGS.length}`);

  // ── Feature Flags (default catalog) ───────────────────────────────────
  const FEATURE_FLAGS = [
    { key: 'max_seats', label: 'Max Seats', type: 'int', defaultValue: '1', description: 'Maximum concurrent activations per license', metered: false, resetPeriod: null, softLimitThresholds: JSON.stringify({ warn: 80, critical: 95 }) },
    { key: 'pro_export', label: 'Pro Export', type: 'bool', defaultValue: 'false', description: 'Enable high-resolution export pipeline', metered: false, resetPeriod: null, softLimitThresholds: null },
    { key: 'priority_sync', label: 'Priority Sync', type: 'bool', defaultValue: 'false', description: 'Priority queue for cloud sync', metered: false, resetPeriod: null, softLimitThresholds: null },
    { key: 'team_lib', label: 'Team Library', type: 'bool', defaultValue: 'false', description: 'Shared team asset library', metered: false, resetPeriod: null, softLimitThresholds: null },
    { key: 'floating_pool', label: 'Floating Pool', type: 'bool', defaultValue: 'false', description: 'Floating license seat pool', metered: false, resetPeriod: null, softLimitThresholds: null },
    { key: 'renders_per_month', label: 'Renders / Month', type: 'int', defaultValue: '0', description: 'Cloud render minutes per month', metered: true, resetPeriod: 'MONTHLY', softLimitThresholds: JSON.stringify({ warn: 80, critical: 95 }) },
    { key: 'projects', label: 'Max Projects', type: 'int', defaultValue: '5', description: 'Maximum number of projects', metered: false, resetPeriod: null, softLimitThresholds: null },
    { key: 'offline_mode', label: 'Offline Mode', type: 'bool', defaultValue: 'false', description: 'Allow extended offline use', metered: false, resetPeriod: null, softLimitThresholds: null },
  ];
  for (const f of FEATURE_FLAGS) {
    await prisma.featureFlag.upsert({
      where: { key: f.key },
      update: { label: f.label, defaultValue: f.defaultValue, description: f.description },
      create: f,
    });
  }
  console.log(`  ✓ Feature Flags: ${FEATURE_FLAGS.length}`);

  console.log('\n✅ Seed complete.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
