/**
 * Aegis — Seed extension for the 10 enterprise features.
 *
 * Adds demo data for: SSO/SCIM, Pricing Models, Coupons, Certificate Pins,
 * Tamper Rules, Device Posture, IP Allowlist, NLQ history, Auto-Responder logs,
 * SDK builds, Webhook simulations.
 *
 * Run with: `npx tsx prisma/seed-enterprise.ts`
 */

import { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';

const prisma = new PrismaClient();
const ORG_ID = 'org_aegis_demo';

async function main() {
  console.log('🌱 Seeding enterprise feature data…');

  // ── #1 SSO Connection + SCIM mappings ─────────────────────────────────
  const sso = await prisma.sSOConnection.upsert({
    where: { id: 'sso_demo_001' },
    update: {},
    create: {
      id: 'sso_demo_001',
      organizationId: ORG_ID,
      enabled: true,
      idpType: 'okta',
      idpMetadataUrl: 'https://aegis-demo.okta.com/app/exk123456789/sso/saml/metadata',
      idpEntityId: 'http://www.okta.com/exk123456789',
      spEntityId: 'https://api.aegis-demo.io/saml/sp',
      acsUrl: 'https://api.aegis-demo.io/saml/acs',
      certificateFingerprint: 'AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12',
      scimEnabled: true,
      scimEndpoint: 'https://api.aegis-demo.io/scim/v2',
      scimBearerTokenHash: createHash('sha256').update('demo_scim_token_001').digest('hex'),
      scimBearerTokenPrefix: 'scim_demo_',
      jitProvisioning: true,
      groupMappings: JSON.stringify([
        { idpGroup: 'Aegis-Admins', aegisRole: 'ADMIN' },
        { idpGroup: 'Aegis-Billing', aegisRole: 'BILLING' },
        { idpGroup: 'Aegis-Support', aegisRole: 'SUPPORT' },
        { idpGroup: 'Aegis-Readonly', aegisRole: 'READONLY' },
      ]),
      provisionedUsers: 5,
      lastSyncAt: new Date(Date.now() - 3600_000),
    },
  });
  console.log(`  ✓ SSO Connection: ${sso.id}`);

  // ── #7 Pricing Models ─────────────────────────────────────────────────
  const pricingModels = [
    { policyId: 'pol_atlas_pro', modelType: 'flat', basePriceCents: 4900, currency: 'USD', tiers: '[]', trialDays: 0 },
    { policyId: 'pol_atlas_trial', modelType: 'flat', basePriceCents: 0, currency: 'USD', tiers: '[]', trialDays: 14 },
    { policyId: 'pol_atlas_perp', modelType: 'flat', basePriceCents: 29900, currency: 'USD', tiers: '[]', trialDays: 0 },
    { policyId: 'pol_orbit_team', modelType: 'tiered', basePriceCents: 19900, currency: 'USD', tiers: JSON.stringify([
      { upTo: 5, priceCents: 19900, label: 'Up to 5 seats' },
      { upTo: 15, priceCents: 49900, label: '6-15 seats' },
      { upTo: 25, priceCents: 99900, label: '16-25 seats' },
    ]), trialDays: 0 },
    { policyId: 'pol_vault_indiv', modelType: 'overage', basePriceCents: 1900, currency: 'USD', overagePriceCents: 50, includedQuantity: 100, meteredFeature: 'priority_sync', tiers: '[]', trialDays: 0 },
  ];
  for (const pm of pricingModels) {
    await prisma.pricingModel.upsert({
      where: { policyId: pm.policyId },
      update: {},
      create: pm as any,
    });
  }
  console.log(`  ✓ Pricing Models: ${pricingModels.length}`);

  // ── #8 Coupons ────────────────────────────────────────────────────────
  const coupons = [
    {
      id: 'cpn_welcome20', code: 'WELCOME20', description: '20% off for new customers',
      discountType: 'percent', discountValue: 20, currency: 'USD',
      applicablePolicyIds: '[]', maxRedemptions: 1000, maxRedemptionsPerCustomer: 1,
      redemptionsCount: 47, stackedWith: '[]', startsAt: new Date('2026-01-01'),
      endsAt: new Date('2026-12-31'), newCustomersOnly: true, active: true,
    },
    {
      id: 'cpn_blackfriday', code: 'BLACKFRIDAY40', description: 'Black Friday — 40% off annual',
      discountType: 'percent', discountValue: 40, currency: 'USD',
      applicablePolicyIds: JSON.stringify(['pol_atlas_pro', 'pol_orbit_team']),
      maxRedemptions: 500, maxRedemptionsPerCustomer: 1, redemptionsCount: 213,
      stackedWith: '[]', startsAt: new Date('2026-11-24'), endsAt: new Date('2026-11-30'),
      newCustomersOnly: false, active: true,
    },
    {
      id: 'cpn_extension7', code: 'EXTEND7', description: '7-day trial extension (support courtesy)',
      discountType: 'trial_extension', discountValue: 7, currency: 'USD',
      applicablePolicyIds: JSON.stringify(['pol_atlas_trial']),
      maxRedemptions: null, maxRedemptionsPerCustomer: 1, redemptionsCount: 12,
      stackedWith: '[]', startsAt: null, endsAt: null, newCustomersOnly: false, active: true,
    },
    {
      id: 'cpn_flat50', code: 'FLAT50', description: '$50 off any subscription',
      discountType: 'fixed', discountValue: 5000, currency: 'USD',
      applicablePolicyIds: '[]', maxRedemptions: 100, maxRedemptionsPerCustomer: 1,
      redemptionsCount: 34, stackedWith: JSON.stringify(['cpn_welcome20']),
      startsAt: new Date('2026-03-01'), endsAt: null, newCustomersOnly: false, active: true,
    },
    {
      id: 'cpn_expired', code: 'SUMMER2024', description: 'Expired summer promo',
      discountType: 'percent', discountValue: 25, currency: 'USD',
      applicablePolicyIds: '[]', maxRedemptions: 200, maxRedemptionsPerCustomer: 1,
      redemptionsCount: 198, stackedWith: '[]', startsAt: new Date('2024-06-01'),
      endsAt: new Date('2024-08-31'), newCustomersOnly: false, active: false,
    },
  ];
  for (const c of coupons) {
    await prisma.coupon.upsert({
      where: { id: c.id },
      update: {},
      create: { ...c, organizationId: ORG_ID } as any,
    });
  }
  console.log(`  ✓ Coupons: ${coupons.length}`);

  // ── #9 Certificate Pins + Tamper Rules ────────────────────────────────
  const pins = [
    { id: 'pin_v1', label: 'Production v1 (Ed25519)', publicKeyHash: 'sha256:4b7c8d2e9f1a3b6c5d8e2f7a9b1c4d6e8f2a5b7c9d1e3f6a8b0c2d4e6f8a1b3', spkiBase64: 'MCowBQYDK2VwAyEA4b7c8d2e9f1a3b6c5d8e2f7a9b1c4d6e8f2a5b7c9d1e3f6a8b0c2d4e6f8a1b3=', status: 'retired', notes: 'Rotated 2026-06-01' },
    { id: 'pin_v2', label: 'Production v2 (Ed25519)', publicKeyHash: 'sha256:9e2f1a4b7c8d3e6f5a2b9c1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a2b5c8d1e4f7', spkiBase64: 'MCowBQYDK2VwAyEA9e2f1a4b7c8d3e6f5a2b9c1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a2b5c8d1e4f7=', status: 'active', rotatedFrom: 'sha256:4b7c8d2e9f1a3b6c5d8e2f7a9b1c4d6e8f2a5b7c9d1e3f6a8b0c2d4e6f8a1b3' },
    { id: 'pin_v3_staged', label: 'Production v3 (staged for rotation)', publicKeyHash: 'sha256:1a4b7c8d3e6f5a2b9c1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a2b5c8d1e4f7a9b2c5d8e1f4', spkiBase64: 'MCowBQYDK2VwAyEA1a4b7c8d3e6f5a2b9c1d4e7f8a3b6c5d2e9f1a8b4c7d3e6f0a2b5c8d1e4f7a9b2c5d8e1f4=', status: 'staged', notes: 'Staged 2026-07-15 — pending client SDK update' },
  ];
  for (const p of pins) {
    await prisma.certificatePin.upsert({
      where: { id: p.id },
      update: {},
      create: { ...p, organizationId: ORG_ID } as any,
    });
  }
  console.log(`  ✓ Certificate Pins: ${pins.length}`);

  const tamperRules = [
    { id: 'tr_signature', signalType: 'signature_failure', riskScore: 95, autoAction: 'wipe', dualControlRequired: true, cooldownMinutes: 1440 },
    { id: 'tr_integrity', signalType: 'integrity_mismatch', riskScore: 92, autoAction: 'wipe', dualControlRequired: true, cooldownMinutes: 1440 },
    { id: 'tr_debugger', signalType: 'debugger_detected', riskScore: 70, autoAction: 'lock', dualControlRequired: false, cooldownMinutes: 360 },
    { id: 'tr_clock', signalType: 'clock_rollback', riskScore: 45, autoAction: 'warn', dualControlRequired: false, cooldownMinutes: 60 },
    { id: 'tr_fanout', signalType: 'fingerprint_fanout', riskScore: 35, autoAction: 'warn', dualControlRequired: false, cooldownMinutes: 60 },
    { id: 'tr_pin', signalType: 'pin_mismatch', riskScore: 88, autoAction: 'lock', dualControlRequired: true, cooldownMinutes: 720 },
  ];
  for (const r of tamperRules) {
    await prisma.tamperRule.upsert({
      where: { id: r.id },
      update: {},
      create: { ...r, organizationId: ORG_ID } as any,
    });
  }
  console.log(`  ✓ Tamper Rules: ${tamperRules.length}`);

  // ── #10 ZTNA: Device Posture + IP Allowlist ───────────────────────────
  const devices = [
    { id: 'dev_001', userId: 'usr_owner_001', deviceId: 'dev_avery_mac', deviceLabel: 'Avery MacBook Pro', platform: 'mac', browser: 'Safari 17', trusted: true, trustedAt: new Date(Date.now() - 7 * 86400_000), trustedUntil: new Date(Date.now() + 23 * 86400_000), postureScore: 95, postureChecks: JSON.stringify({ disk_encrypted: true, screen_lock: true, os_version: '15.2', av_installed: true }) },
    { id: 'dev_002', userId: 'usr_admin_002', deviceId: 'dev_priya_win', deviceLabel: 'Priya ThinkPad', platform: 'windows', browser: 'Chrome 131', trusted: true, trustedAt: new Date(Date.now() - 3 * 86400_000), trustedUntil: new Date(Date.now() + 27 * 86400_000), postureScore: 88, postureChecks: JSON.stringify({ disk_encrypted: true, screen_lock: true, os_version: '11 Pro', av_installed: true }) },
    { id: 'dev_003', userId: 'usr_support_003', deviceId: 'dev_marcus_unknown', deviceLabel: 'Unknown device', platform: null, browser: 'Firefox 133', trusted: false, postureScore: 45, postureChecks: JSON.stringify({ disk_encrypted: false, screen_lock: false, os_version: 'unknown', av_installed: false }) },
  ];
  for (const d of devices) {
    await prisma.devicePosture.upsert({
      where: { id: d.id },
      update: {},
      create: d as any,
    });
  }
  console.log(`  ✓ Device Posture: ${devices.length}`);

  const allowlist = [
    { id: 'ip_001', cidr: '203.0.113.0/24', label: 'Aegis HQ (Singapore)', trusted: true, createdBy: 'usr_owner_001' },
    { id: 'ip_002', cidr: '198.51.100.0/28', label: 'Aegis remote workers', trusted: true, createdBy: 'usr_owner_001' },
    { id: 'ip_003', cidr: '0.0.0.0/0', label: 'Catch-all (logged only, MFA required)', trusted: false, createdBy: 'usr_owner_001' },
  ];
  for (const ip of allowlist) {
    await prisma.ipAllowlistEntry.upsert({
      where: { id: ip.id },
      update: {},
      create: { ...ip, organizationId: ORG_ID } as any,
    });
  }
  console.log(`  ✓ IP Allowlist: ${allowlist.length}`);

  // ── #11 NLQ Query History ─────────────────────────────────────────────
  const nlqQueries = [
    { id: 'nlq_001', userId: 'usr_owner_001', query: 'Show me churned customers this quarter', translatedSql: 'SELECT * FROM "Customer" WHERE "plan" = \'starter\' AND "createdAt" < ...', translatedApi: 'GET /api/v1/customers?plan=starter&churned=true', resultSummary: 'Found 3 churned customers in Q3 2026', rowCount: 3, executionMs: 142, success: true },
    { id: 'nlq_002', userId: 'usr_owner_001', query: 'What is our MRR growth vs last month?', translatedSql: null, translatedApi: 'GET /api/v1/revenue/summary?compare=last_month', resultSummary: 'MRR grew 4.2% MoM ($253,400 → $264,200)', rowCount: 1, executionMs: 89, success: true },
    { id: 'nlq_003', userId: 'usr_admin_002', query: 'List all machines with tamper signals > 80', translatedSql: 'SELECT m.* FROM "Machine" m JOIN "TamperSignal" t ON ... WHERE t."riskScore" > 80', translatedApi: 'GET /api/v1/anomaly?minRisk=80', resultSummary: 'Found 3 machines with high-risk tamper signals', rowCount: 3, executionMs: 215, success: true },
    { id: 'nlq_004', userId: 'usr_owner_001', query: 'Delete all customers', translatedSql: null, translatedApi: null, resultSummary: null, rowCount: 0, executionMs: 5, success: false, errorMessage: 'Blocked: destructive action requires explicit confirmation' },
  ];
  for (const q of nlqQueries) {
    await prisma.nlqQuery.upsert({
      where: { id: q.id },
      update: {},
      create: q as any,
    });
  }
  console.log(`  ✓ NLQ Queries: ${nlqQueries.length}`);

  // ── #12 Auto-Responder Logs ───────────────────────────────────────────
  const arLogs = [
    { id: 'arl_001', ticketId: 'tkt_001', category: 'activation', sentiment: 'neutral', confidence: 0.88, autoResponded: true, escalatedToHuman: false, responseTimeMs: 1240, modelVersion: 'aegis-ar-v1.3' },
    { id: 'arl_002', ticketId: 'tkt_002', category: 'billing', sentiment: 'frustrated', confidence: 0.72, autoResponded: false, escalatedToHuman: true, responseTimeMs: 890, modelVersion: 'aegis-ar-v1.3' },
    { id: 'arl_003', ticketId: 'tkt_003', category: 'technical', sentiment: 'angry', confidence: 0.65, autoResponded: false, escalatedToHuman: true, responseTimeMs: 1100, modelVersion: 'aegis-ar-v1.3' },
    { id: 'arl_004', ticketId: 'tkt_004', category: 'activation', sentiment: 'positive', confidence: 0.92, autoResponded: true, escalatedToHuman: false, responseTimeMs: 980, modelVersion: 'aegis-ar-v1.3' },
  ];
  for (const l of arLogs) {
    await prisma.autoResponderLog.upsert({
      where: { id: l.id },
      update: {},
      create: l as any,
    });
  }
  console.log(`  ✓ Auto-Responder Logs: ${arLogs.length}`);

  // ── #5 SDK Builds ─────────────────────────────────────────────────────
  const sdkBuilds = [
    { id: 'sdk_ts_001', language: 'typescript', version: '3.4.1', config: JSON.stringify({ endpoints: ['/v1/activate', '/v1/heartbeat'], scopes: ['licenses:read'] }), downloadUrl: '/downloads/aegis-sdk-ts-3.4.1.tgz', sizeBytes: 184320, buildStatus: 'ready', requestedBy: 'usr_owner_001' },
    { id: 'sdk_py_001', language: 'python', version: '3.4.1', config: JSON.stringify({ endpoints: ['/v1/activate', '/v1/heartbeat'], scopes: ['licenses:read'] }), downloadUrl: '/downloads/aegis-sdk-py-3.4.1.tar.gz', sizeBytes: 156432, buildStatus: 'ready', requestedBy: 'usr_owner_001' },
    { id: 'sdk_go_001', language: 'go', version: '3.4.0', config: JSON.stringify({ endpoints: ['/v1/activate', '/v1/heartbeat'], scopes: ['licenses:read'] }), downloadUrl: '/downloads/aegis-sdk-go-3.4.0.tar.gz', sizeBytes: 201432, buildStatus: 'ready', requestedBy: 'usr_admin_002' },
    { id: 'sdk_rs_001', language: 'rust', version: '0.4.0', config: JSON.stringify({ endpoints: ['/v1/activate', '/v1/heartbeat'], scopes: ['licenses:read'] }), downloadUrl: null, sizeBytes: null, buildStatus: 'building', buildLog: 'Compiling ring v0.17...\nCompiling ed25519-dalek v2.1...', requestedBy: 'usr_admin_002' },
    { id: 'sdk_java_001', language: 'java', version: '3.4.0', config: JSON.stringify({ endpoints: ['/v1/activate', '/v1/heartbeat'], scopes: ['licenses:read'] }), downloadUrl: '/downloads/aegis-sdk-java-3.4.0.jar', sizeBytes: 412880, buildStatus: 'ready', requestedBy: 'usr_owner_001' },
    { id: 'sdk_csharp_001', language: 'csharp', version: '3.4.0', config: JSON.stringify({ endpoints: ['/v1/activate', '/v1/heartbeat'], scopes: ['licenses:read'] }), downloadUrl: '/downloads/aegis-sdk-csharp-3.4.0.nupkg', sizeBytes: 288640, buildStatus: 'ready', requestedBy: 'usr_owner_001' },
  ];
  for (const b of sdkBuilds) {
    await prisma.sdkBuild.upsert({
      where: { id: b.id },
      update: {},
      create: { ...b, organizationId: ORG_ID } as any,
    });
  }
  console.log(`  ✓ SDK Builds: ${sdkBuilds.length}`);

  // ── #6 Webhook Simulations ────────────────────────────────────────────
  const sims = [
    { id: 'wsim_001', endpointId: 'whk_001', event: 'license.created', payload: JSON.stringify({ licenseId: 'lic_demo', key: 'AEGIS-XXXX-XXXX-XXXX-XXXX', status: 'ACTIVE' }), responseStatus: 200, responseTimeMs: 142, success: true, simulatedBy: 'usr_owner_001' },
    { id: 'wsim_002', endpointId: 'whk_001', event: 'machine.activated', payload: JSON.stringify({ machineId: 'mch_demo', licenseId: 'lic_demo', country: 'Singapore' }), responseStatus: 200, responseTimeMs: 89, success: true, simulatedBy: 'usr_owner_001' },
    { id: 'wsim_003', endpointId: 'whk_002', event: 'wallet.credited', payload: JSON.stringify({ customerId: 'cus_001', amountCents: 50000, currency: 'USD' }), responseStatus: 500, responseTimeMs: 5023, success: false, errorMessage: 'Internal Server Error', simulatedBy: 'usr_admin_002' },
    { id: 'wsim_004', endpointId: 'whk_003', event: 'license.revoked', payload: JSON.stringify({ licenseId: 'lic_013', reason: 'chargeback_fraud' }), responseStatus: 0, responseTimeMs: 10000, success: false, errorMessage: 'Connection timeout', simulatedBy: 'usr_owner_001' },
  ];
  for (const s of sims) {
    await prisma.webhookSimulation.upsert({
      where: { id: s.id },
      update: {},
      create: s as any,
    });
  }
  console.log(`  ✓ Webhook Simulations: ${sims.length}`);

  console.log('\n✅ Enterprise feature seed complete.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
