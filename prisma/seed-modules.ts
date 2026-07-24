/**
 * Seed FeatureModule records — defines all activatable modules in the system.
 * Run with: npx tsx prisma/seed-modules.ts
 */

import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const ORG_ID = 'org_aegis_demo';

const MODULES = [
  // ── Core (always enabled) ─────────────────────────────────────────────
  { key: 'core-licensing', name: 'License Management', description: 'Issue, revoke, suspend, and manage software licenses with Ed25519 signed certificates.', category: 'core', icon: 'KeyRound', enabled: true, requiredEnvVars: '["AEGIS_SIGNING_SEED"]', dependencies: '[]' },
  { key: 'core-customers', name: 'Customer Management', description: 'Customer profiles, locale preferences, and wallet balance tracking.', category: 'core', icon: 'Users', enabled: true, requiredEnvVars: '[]', dependencies: '[]' },
  { key: 'core-audit', name: 'Audit Log', description: 'Immutable, hash-chained audit trail for every action in the system.', category: 'core', icon: 'ScrollText', enabled: true, requiredEnvVars: '[]', dependencies: '[]' },
  { key: 'core-auth', name: 'Authentication', description: 'JWT-based auth with refresh token rotation, family-based reuse detection, and PBKDF2 password hashing.', category: 'core', icon: 'Lock', enabled: true, requiredEnvVars: '["JWT_ACCESS_SECRET","JWT_REFRESH_SECRET"]', dependencies: '[]' },

  // ── Security ──────────────────────────────────────────────────────────
  { key: 'sso-saml', name: 'SAML SSO + SCIM', description: 'Enterprise single sign-on via SAML 2.0 with SCIM 2.0 user provisioning. Supports Okta, Azure AD, Google Workspace.', category: 'security', icon: 'Shield', enabled: true, requiredEnvVars: '[]', dependencies: '["core-auth"]' },
  { key: 'passkeys', name: 'Passkey / WebAuthn', description: 'Passwordless authentication using platform authenticators (Face ID, Touch ID, Windows Hello) with real CBOR + signature verification.', category: 'security', icon: 'Fingerprint', enabled: true, requiredEnvVars: '["WEBAUTHN_RP_ID","WEBAUTHN_ORIGIN"]', dependencies: '["core-auth"]' },
  { key: 'totp', name: 'TOTP MFA', description: 'Time-based one-time passwords (RFC 6238) for two-factor authentication. Compatible with Google Authenticator, Authy, 1Password.', category: 'security', icon: 'Smartphone', enabled: true, requiredEnvVars: '[]', dependencies: '["core-auth"]' },
  { key: 'ztna', name: 'Zero Trust Network Access', description: 'Device posture scoring, IP allowlist with CIDR matching, and context-based MFA enforcement for admin access.', category: 'security', icon: 'ShieldCheck', enabled: true, requiredEnvVars: '[]', dependencies: '["core-auth"]' },
  { key: 'cert-pinning', name: 'Certificate Pinning + Tamper Sealing', description: 'SHA-256 SPKI pin rotation (staged→active→retired) and configurable tamper signal rules with auto-lock/wipe.', category: 'security', icon: 'Lock', enabled: true, requiredEnvVars: '[]', dependencies: '["core-licensing"]' },
  { key: 'dark-web', name: 'Dark Web Monitoring', description: 'Scan GitHub, Gists, and HaveIBeenPwned for leaked license keys, credentials, and domain mentions.', category: 'security', icon: 'Search', enabled: false, requiredEnvVars: '["GITHUB_TOKEN","HIBP_API_KEY"]', dependencies: '["core-licensing"]' },

  // ── Billing ───────────────────────────────────────────────────────────
  { key: 'stripe', name: 'Stripe Payments', description: 'Subscription billing via Stripe Checkout Sessions + Customer Portal. Webhook signature verification.', category: 'billing', icon: 'CreditCard', enabled: false, requiredEnvVars: '["STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET"]', dependencies: '["core-customers"]' },
  { key: 'nowpayments', name: 'NOWPayments Crypto', description: 'Cryptocurrency wallet deposits via NOWPayments IPN webhooks with HMAC-SHA256 signature verification.', category: 'billing', icon: 'Wallet', enabled: false, requiredEnvVars: '["NOWPAYMENTS_IPN_SECRET"]', dependencies: '["core-customers"]' },
  { key: 'coupons', name: 'Coupon System', description: 'Promo codes with percent/fixed/trial-extension/feature-unlock discounts, stacking rules, and atomic redemption.', category: 'billing', icon: 'Ticket', enabled: true, requiredEnvVars: '[]', dependencies: '["core-licensing"]' },
  { key: 'pricing', name: 'Usage-Based Pricing', description: 'Tiered, overage, and stair-step pricing models with live cost preview calculator.', category: 'billing', icon: 'DollarSign', enabled: true, requiredEnvVars: '[]', dependencies: '["core-licensing"]' },
  { key: 'partners', name: 'Partner/Reseller Portal', description: 'Multi-tier partner program (bronze→platinum) with automatic commission calculation and Stripe Connect payouts.', category: 'billing', icon: 'Handshake', enabled: false, requiredEnvVars: '[]', dependencies: '["core-customers"]' },

  // ── Intelligence ──────────────────────────────────────────────────────
  { key: 'revenue-intelligence', name: 'Revenue Intelligence', description: 'MRR tracking, revenue waterfall, NRR/GRR, cohort retention, and segment breakdowns.', category: 'intelligence', icon: 'TrendingUp', enabled: true, requiredEnvVars: '[]', dependencies: '["core-customers","core-licensing"]' },
  { key: 'customer-health', name: 'Customer Health Score AI', description: 'ML-based churn prediction with weighted health scoring (utilization, recency, payments, support, age).', category: 'intelligence', icon: 'Heart', enabled: true, requiredEnvVars: '[]', dependencies: '["core-customers"]' },
  { key: 'anomaly-detection', name: 'Anomaly Detection', description: 'AI-powered tamper signal scoring with explainable factors and recommended actions.', category: 'intelligence', icon: 'Brain', enabled: true, requiredEnvVars: '[]', dependencies: '["core-licensing"]' },
  { key: 'optimization', name: 'License Optimization AI', description: 'Automated upsell/downsell/training/retention recommendations based on usage patterns and health scores.', category: 'intelligence', icon: 'Sparkles', enabled: true, requiredEnvVars: '[]', dependencies: '["customer-health"]' },
  { key: 'nlq', name: 'Natural Language Query', description: 'Ask questions in plain English — the system translates to API calls and returns human-readable summaries.', category: 'intelligence', icon: 'MessageSquare', enabled: true, requiredEnvVars: '[]', dependencies: '[]' },

  // ── Integration ───────────────────────────────────────────────────────
  { key: 'webhooks', name: 'Webhook System', description: 'HMAC-signed webhook delivery with exponential backoff retry, dead-letter queue, and event simulator.', category: 'integration', icon: 'Webhook', enabled: true, requiredEnvVars: '[]', dependencies: '[]' },
  { key: 'email', name: 'Transactional Email', description: 'Multi-provider email (Resend, AWS SES, console) for license issued, expiring, expired, and payment alerts.', category: 'integration', icon: 'Mail', enabled: false, requiredEnvVars: '["RESEND_API_KEY"]', dependencies: '[]' },
  { key: 'compliance', name: 'Compliance Center', description: 'GDPR, SOC2, ISO 27001, HIPAA, PCI-DSS evidence collection with SHA-256 hash verification and auto-expiry.', category: 'integration', icon: 'FileCheck', enabled: false, requiredEnvVars: '[]', dependencies: '[]' },

  // ── Developer ─────────────────────────────────────────────────────────
  { key: 'sdk-generation', name: 'Multi-Language SDK Generation', description: 'Generate working SDK clients in TypeScript, Python, Go, Rust, Java, and C# with real activate/heartbeat/validate methods.', category: 'developer', icon: 'Code', enabled: true, requiredEnvVars: '[]', dependencies: '["core-licensing"]' },
  { key: 'sdk-telemetry', name: 'SDK Telemetry', description: 'Real-time SDK usage analytics — events by language, error rates, activation/heartbeat durations.', category: 'developer', icon: 'Activity', enabled: true, requiredEnvVars: '[]', dependencies: '["sdk-generation"]' },
  { key: 'nft-minting', name: 'NFT License Minting', description: 'Mint licenses as on-chain NFTs (Polygon/Ethereum/Base/Arbitrum) with IPFS metadata and transferable ownership.', category: 'developer', icon: 'Coins', enabled: false, requiredEnvVars: '["NFT_MINTER_PRIVATE_KEY","NFT_CONTRACT_POLYGON"]', dependencies: '["core-licensing"]' },

  // ── Automation ────────────────────────────────────────────────────────
  { key: 'lifecycle-rules', name: 'Lifecycle Automation', description: 'Trigger-based rules: license.expiring→extend, payment.failed→suspend, tamper.detected→escalate, churn_risk→notify.', category: 'intelligence', icon: 'GitBranch', enabled: true, requiredEnvVars: '["CRON_SECRET"]', dependencies: '["core-licensing"]' },
  { key: 'ai-support', name: 'AI Support Auto-Responder', description: 'Automatic ticket classification (billing/activation/technical/feature) with sentiment analysis and escalation.', category: 'intelligence', icon: 'LifeBuoy', enabled: true, requiredEnvVars: '[]', dependencies: '[]' },
];

async function main() {
  console.log('🌱 Seeding feature modules…');
  for (const m of MODULES) {
    await prisma.featureModule.upsert({
      where: { organizationId_key: { organizationId: ORG_ID, key: m.key } },
      update: { name: m.name, description: m.description, category: m.category, icon: m.icon },
      create: { ...m, organizationId: ORG_ID },
    });
  }
  console.log(`  ✓ Feature Modules: ${MODULES.length}`);
  console.log('\n✅ Module seed complete.');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(async () => { await prisma.$disconnect(); });
