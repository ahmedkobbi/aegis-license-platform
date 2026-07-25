/**
 * Backfill profile-module fields:
 *   - User.name   (display name for the 5 seeded owners)
 *   - Customer.passwordHash + emailVerifiedAt  (for the first customer, so
 *     the portal login demo works)
 *
 * Run AFTER prisma/seed.ts + prisma/seed-enterprise.ts.
 */
import { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';

const prisma = new PrismaClient();

// Demo password for the customer portal: "AegisCustomer!2026"
// Hashed with the same PBKDF2 scheme used by lib/password.ts.
const ITERATIONS = 600_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

async function pbkdf2(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password) as BufferSource,
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const hash = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BYTES * 8,
  );
  const saltB64 = Buffer.from(salt).toString('base64');
  const hashB64 = Buffer.from(hash).toString('base64');
  return `pbkdf2$sha256$${ITERATIONS}$${saltB64}$${hashB64}`;
}

const OWNER_NAMES: Record<string, string> = {
  'owner@aegis-demo.io': 'Dana Whitfield',
  'admin@aegis-demo.io': 'Marcus Chen',
  'billing@aegis-demo.io': 'Priya Subramanian',
  'support@aegis-demo.io': 'Hugo Lefebvre',
  'billing-bot@aegis-demo.io': 'Billing Bot',
};

// Demo passwords for staff accounts. In production these would be set
// via the signup flow with argon2id hashing. For local dev, we use
// PBKDF2 (which the password lib supports without native deps).
const OWNER_PASSWORDS: Record<string, string> = {
  'owner@aegis-demo.io': 'AegisOwner!2026',
  'admin@aegis-demo.io': 'AegisAdmin!2026',
  'billing@aegis-demo.io': 'AegisBilling!2026',
  'support@aegis-demo.io': 'AegisSupport!2026',
  'billing-bot@aegis-demo.io': 'AegisBot!2026',
};

async function main() {
  console.log('→ Backfilling User.name + emailVerifiedAt + real passwordHash...');
  const users = await prisma.user.findMany();
  for (const u of users) {
    const name = OWNER_NAMES[u.email] ?? u.email.split('@')[0];
    const password = OWNER_PASSWORDS[u.email];
    const data: { name: string; emailVerifiedAt: Date; passwordHash?: string; mfaEnabled?: boolean } = {
      name,
      emailVerifiedAt: new Date(), // owners are pre-verified in dev
      mfaEnabled: false, // dev convenience — skip MFA for testing
    };
    if (password) {
      data.passwordHash = await pbkdf2(password);
    }
    await prisma.user.update({
      where: { id: u.id },
      data,
    });
    console.log(`  ✓ ${u.email} → "${name}"${password ? ' (password set)' : ''}`);
  }

  console.log('→ Giving cus_001 portal login credentials...');
  // Pick the first customer; they will be our demo portal user.
  const customer = await prisma.customer.findFirst({ where: { id: 'cus_001' } });
  if (!customer) {
    console.warn('  ⚠ cus_001 not found — skipping customer backfill');
    return;
  }
  const hash = await pbkdf2('AegisCustomer!2026');
  await prisma.customer.update({
    where: { id: customer.id },
    data: {
      passwordHash: hash,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`  ✓ ${customer.email} can now log in to the portal with "AegisCustomer!2026"`);

  // Create a CUSTOMER-role User linked to cus_001 so the same /profile
  // endpoint works for both staff and customer sessions. The customer logs
  // in with the same email + "AegisCustomer!2026".
  console.log('→ Linking a CUSTOMER-role User to cus_001...');
  const existingCustomerUser = await prisma.user.findUnique({
    where: { email: customer.email },
  });
  if (existingCustomerUser) {
    await prisma.user.update({
      where: { id: existingCustomerUser.id },
      data: { role: 'CUSTOMER', customerId: customer.id, name: customer.name ?? 'Amelia Tan' },
    });
    console.log(`  ✓ Re-purposed existing User ${existingCustomerUser.email} → role=CUSTOMER, customerId=${customer.id}`);
  } else {
    await prisma.user.create({
      data: {
        id: `usr_${crypto.randomUUID().slice(0, 12)}`,
        organizationId: customer.organizationId,
        email: customer.email,
        passwordHash: hash,
        name: customer.name ?? 'Amelia Tan',
        role: 'CUSTOMER',
        customerId: customer.id,
        emailVerifiedAt: new Date(),
      },
    });
    console.log(`  ✓ Created CUSTOMER User for ${customer.email}`);
  }

  console.log('✅ Profile backfill complete.');
}

main()
  .catch((e) => {
    console.error('Profile seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
