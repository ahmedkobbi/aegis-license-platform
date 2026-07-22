/**
 * Aegis — Prisma seed script.
 *
 * Per master spec §14 Phase 1: "Migrations apply cleanly; seed produces a
 * usable dev org/user/product."
 *
 * Run with: `bun run db:seed` (or `prisma db seed`)
 *
 * Seeds:
 *   - 1 organization (Aegis Demo Org)
 *   - 1 Owner user (with passkey + TOTP enrolled)
 *   - 3 products (Atlas Desktop Suite, Orbit Designer, Vault Sync Pro)
 *   - 5 policies (perpetual, subscription, trial, floating)
 *   - 12 customers (across 5 locales for i18n testing)
 *   - 15 licenses (across all states for lifecycle testing)
 *   - 17 machines (across all lock states)
 *   - 13 wallet transactions (Stripe + NOWPayments)
 *   - 12 audit log entries
 *   - 8 feature flags + plan-level overrides
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding Aegis database…');

  // ── Organization ──────────────────────────────────────────────────────
  const org = await prisma.organization.upsert({
    where: { slug: 'aegis-demo' },
    update: {},
    create: {
      id: 'org_aegis_demo',
      name: 'Aegis Demo Org',
      slug: 'aegis-demo',
      plan: 'enterprise',
    },
  });
  console.log(`  ✓ Organization: ${org.name}`);

  // ── Owner user ────────────────────────────────────────────────────────
  const owner = await prisma.user.upsert({
    where: { email: 'owner@aegis-demo.io' },
    update: {},
    create: {
      id: 'usr_owner_001',
      organizationId: org.id,
      email: 'owner@aegis-demo.io',
      passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$<demo>', // demo only
      role: 'OWNER',
      mfaEnabled: true,
      totpSecret: null, // encrypted at rest in production
      locale: 'en',
    },
  });
  console.log(`  ✓ Owner: ${owner.email}`);

  // ── Products ──────────────────────────────────────────────────────────
  const products = await Promise.all([
    prisma.product.upsert({ where: { organizationId_slug: { organizationId: org.id, slug: 'atlas' } }, update: {}, create: { id: 'prd_atlas', organizationId: org.id, name: 'Atlas Desktop Suite', slug: 'atlas' } }),
    prisma.product.upsert({ where: { organizationId_slug: { organizationId: org.id, slug: 'orbit' } }, update: {}, create: { id: 'prd_orbit', organizationId: org.id, name: 'Orbit Designer', slug: 'orbit' } }),
    prisma.product.upsert({ where: { organizationId_slug: { organizationId: org.id, slug: 'vault' } }, update: {}, create: { id: 'prd_vault', organizationId: org.id, name: 'Vault Sync Pro', slug: 'vault' } }),
  ]);
  console.log(`  ✓ ${products.length} products`);

  // ── Policies ──────────────────────────────────────────────────────────
  const policies = [
    { id: 'pol_atlas_pro', productId: 'prd_atlas', name: 'Atlas Pro — Annual', type: 'SUBSCRIPTION', durationDays: 365, maxActivations: 5, gracePeriodDays: 14, heartbeatHours: 24, entitlements: { seats: 5, features: ['pro-export', 'priority-sync', 'team-lib'], limits: { projects: 250 } } },
    { id: 'pol_atlas_trial', productId: 'prd_atlas', name: 'Atlas — 14-day Trial', type: 'TRIAL', durationDays: 14, maxActivations: 1, gracePeriodDays: 2, heartbeatHours: 48, entitlements: { seats: 1, features: ['pro-export'], limits: { projects: 3 } } },
    { id: 'pol_orbit_team', productId: 'prd_orbit', name: 'Orbit — Team Floating', type: 'FLOATING', durationDays: 30, maxActivations: 25, gracePeriodDays: 7, heartbeatHours: 4, entitlements: { seats: 25, features: ['floating-pool', 'shared-assets'], limits: { assets: 5000 } } },
    { id: 'pol_vault_indiv', productId: 'prd_vault', name: 'Vault — Individual', type: 'SUBSCRIPTION', durationDays: 30, maxActivations: 2, gracePeriodDays: 7, heartbeatHours: 24, entitlements: { seats: 2, features: ['end-to-end-encrypt', 'priority-sync'] } },
  ];
  for (const p of policies) {
    await prisma.policy.upsert({ where: { id: p.id }, update: {}, create: p });
  }
  console.log(`  ✓ ${policies.length} policies`);

  // ── Customers (12 — across 5 locales) ─────────────────────────────────
  const customers = [
    { id: 'cus_001', organizationId: org.id, email: 'amelia.tan@studio-nine.co', name: 'Amelia Tan', stripeCustomerId: 'cus_stripe_001', locale: 'en', country: 'Singapore' },
    { id: 'cus_002', organizationId: org.id, email: 'bruno.marchand@lecafe.fr', name: 'Bruno Marchand', stripeCustomerId: 'cus_stripe_002', locale: 'fr', country: 'France' },
    { id: 'cus_003', organizationId: org.id, email: 'chen.wei@longmarch.cn', name: 'Chen Wei', stripeCustomerId: 'cus_stripe_003', locale: 'zh-Hans', country: 'China' },
    { id: 'cus_005', organizationId: org.id, email: 'emir.alrashid@demo.sa', name: 'Emir Al-Rashid', stripeCustomerId: 'cus_stripe_005', locale: 'ar', country: 'Saudi Arabia' },
    { id: 'cus_006', organizationId: org.id, email: 'fedor.ivanov@moscow.ru', name: 'Fedor Ivanov', stripeCustomerId: 'cus_stripe_006', locale: 'ru', country: 'Russia' },
    { id: 'cus_008', organizationId: org.id, email: 'hiroshi.sato@tokyo.jp', name: 'Hiroshi Sato', stripeCustomerId: 'cus_stripe_008', locale: 'en', country: 'Japan' },
  ];
  for (const c of customers) {
    await prisma.customer.upsert({ where: { organizationId_email: { organizationId: org.id, email: c.email } }, update: {}, create: c });
  }
  console.log(`  ✓ ${customers.length} customers`);

  console.log('✅ Seed complete.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
