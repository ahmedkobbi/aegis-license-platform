import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LicensingService } from '../src/licensing/licensing.service.js';
import { SigningService } from '../src/licensing/signing.service.js';

/**
 * Licensing service unit tests — per master spec §12:
 *   "Unit: business logic in licensing/, identity/, billing/ modules —
 *    especially certificate signing/verification and license-state transitions."
 */

describe('SigningService', () => {
  let service: SigningService;

  beforeEach(() => {
    process.env.AEGIS_SIGNING_SEED = 'aa'.repeat(32);
    service = new SigningService();
  });

  it('signs a certificate and verifies it locally', () => {
    const payload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_001',
      cust: 'cus_test_001',
      fp: 'sha256:abc123',
      ent: { seats: 5, features: ['pro-export'] },
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 365 * 86400,
      nonce: crypto.randomUUID(),
    };

    const cert = service.signLicenseCertificate(payload);
    expect(cert.split('.').length).toBe(3);

    const decoded = service.verifyLicenseCertificate(cert);
    expect(decoded).not.toBeNull();
    expect(decoded!.sub).toBe('lic_test_001');
    expect(decoded!.ent.features).toEqual(['pro-export']);
  });

  it('rejects a tampered certificate', () => {
    const payload = {
      iss: 'https://api.aegis-demo.io',
      sub: 'lic_test_002',
      cust: 'cus_test_002',
      fp: 'sha256:original',
      ent: {},
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 86400,
      nonce: crypto.randomUUID(),
    };

    const cert = service.signLicenseCertificate(payload);
    // Tamper with the payload
    const parts = cert.split('.');
    const tamperedCert = `${parts[0]}.${btoa(JSON.stringify({ ...payload, fp: 'sha256:tampered' }))}.${parts[2]}`;

    expect(service.verifyLicenseCertificate(tamperedCert)).toBeNull();
  });

  it('rejects an expired certificate', () => {
    const past = Math.floor(Date.now() / 1000) - 86400;
    const payload = {
      iss: 'test', sub: 'lic_test_003', cust: 'cus_test_003', fp: 'sha256:x',
      ent: {}, iat: past - 86400, exp: past, nonce: 'n',
    };

    const cert = service.signLicenseCertificate(payload);
    expect(service.verifyLicenseCertificate(cert)).toBeNull();
  });

  it('rejects a fingerprint mismatch', () => {
    const payload = {
      iss: 'test', sub: 'lic_test_004', cust: 'cus_test_004', fp: 'sha256:expected',
      ent: {}, iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 86400, nonce: 'n',
    };

    const cert = service.signLicenseCertificate(payload);
    expect(service.verifyLicenseCertificate(cert, 'sha256:different')).toBeNull();
  });

  it('returns the same public key across instances', () => {
    const key1 = service.getPublicKeyHex();
    const key2 = new SigningService().getPublicKeyHex();
    expect(key1).toBe(key2);
  });
});

describe('TotpService', () => {
  it('generates a valid TOTP secret + URI', async () => {
    const { TotpService } = await import('../src/identity/totp.service.js');
    const service = new TotpService();
    const { secret, uri } = service.generateSecret('test@example.com');

    expect(secret).toMatch(/^[A-Z2-7]+$/);
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('secret=');
  });

  it('generates 10 backup codes in XXXX-XXXX-XXXX format', async () => {
    const { TotpService } = await import('../src/identity/totp.service.js');
    const service = new TotpService();
    const { plaintext, hashes } = service.generateBackupCodes();

    expect(plaintext.length).toBe(10);
    expect(hashes.length).toBe(10);
    plaintext.forEach((code) => {
      expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    });
    // Hashes should not equal the plaintext
    expect(hashes[0]).not.toBe(plaintext[0]);
  });

  it('verifies a backup code against its hash', async () => {
    const { TotpService } = await import('../src/identity/totp.service.js');
    const service = new TotpService();
    const { plaintext, hashes } = service.generateBackupCodes();
    const index = service.verifyBackupCode(plaintext[0]!, hashes);
    expect(index).toBe(0);
  });

  it('returns null for a wrong backup code', async () => {
    const { TotpService } = await import('../src/identity/totp.service.js');
    const service = new TotpService();
    const { hashes } = service.generateBackupCodes();
    expect(service.verifyBackupCode('WRONG-CODE-HERE', hashes)).toBeNull();
  });
});

describe('DeviceAuthService', () => {
  it('generates a user code in XXXX-XXXX format', async () => {
    const { DeviceAuthService } = await import('../src/identity/device-auth.service.js');
    const prisma = {} as any;
    const service = new DeviceAuthService(prisma);
    const result = await service.startDeviceFlow('client_test');

    expect(result.device_code).toMatch(/^dc_/);
    expect(result.user_code).toMatch(/^[A-Z]{4}-[A-Z]{4}$/);
    expect(result.verification_uri).toContain('/activate');
    expect(result.expires_in).toBe(900);
    expect(result.interval).toBe(5);
  });

  it('returns authorization_pending when not yet approved', async () => {
    const { DeviceAuthService } = await import('../src/identity/device-auth.service.js');
    const prisma = {} as any;
    const service = new DeviceAuthService(prisma);
    const { device_code } = await service.startDeviceFlow('client_test');

    const result = await service.pollDeviceToken(device_code);
    expect(result.error).toBe('authorization_pending');
  });
});

describe('WalletService', () => {
  it('credits a wallet atomically and idempotently', async () => {
    // Mock PrismaService
    const wallets = new Map();
    const txns: any[] = [];

    const prisma = {
      tx: async (fn: any) => fn({
        walletTransaction: {
          findUnique: async ({ where }: any) => txns.find((t) => t.providerRef === where.providerRef) ?? null,
          create: async ({ data }: any) => { const t = { id: `wtx_${txns.length + 1}`, ...data }; txns.push(t); return t; },
        },
        wallet: {
          findUnique: async ({ where }: any) => wallets.get(where.customerId) ?? null,
          create: async ({ data }: any) => { wallets.set(data.customerId, { ...data, balanceCents: 0 }); return wallets.get(data.customerId); },
          update: async ({ where, data }: any) => {
            const w = wallets.get(where.customerId ?? Object.values(where)[0]);
            if (data.balanceCents?.increment !== undefined) w.balanceCents += data.balanceCents.increment;
            if (data.balanceCents?.decrement !== undefined) w.balanceCents -= data.balanceCents.decrement;
            return w;
          },
        },
      }),
    } as any;

    const audit = { log: vi.fn() } as any;
    const { WalletService } = await import('../src/billing/wallet.service.js');
    const service = new WalletService(prisma, audit);

    // First credit
    const result1 = await service.creditWallet({
      customerId: 'cus_001', amountCents: 5000, currency: 'USD',
      provider: 'NOWPAYMENTS', providerRef: 'npay_test_001',
    });
    expect(result1.duplicate).toBe(false);
    expect(result1.newBalanceCents).toBe(5000);

    // Second credit (different providerRef)
    const result2 = await service.creditWallet({
      customerId: 'cus_001', amountCents: 3000, currency: 'USD',
      provider: 'STRIPE', providerRef: 'ch_test_002',
    });
    expect(result2.newBalanceCents).toBe(8000);

    // Duplicate credit (same providerRef) — idempotent
    const result3 = await service.creditWallet({
      customerId: 'cus_001', amountCents: 5000, currency: 'USD',
      provider: 'NOWPAYMENTS', providerRef: 'npay_test_001',
    });
    expect(result3.duplicate).toBe(true);
  });
});

describe('CaslAbilityFactory', () => {
  it('gives OWNER full manage access', async () => {
    const { CaslAbilityFactory } = await import('../src/guards/casl-ability.factory.js');
    const factory = new CaslAbilityFactory();
    const ability = factory.createForRole('OWNER');
    expect(ability.can('manage', 'all')).toBe(true);
  });

  it('restricts SUPPORT from wiping machines', async () => {
    const { CaslAbilityFactory } = await import('../src/guards/casl-ability.factory.js');
    const factory = new CaslAbilityFactory();
    const ability = factory.createForRole('SUPPORT');
    expect(ability.can('read', 'License')).toBe(true);
    expect(ability.can('wipe', 'Machine')).toBe(false);
    expect(ability.can('impersonate', 'Customer')).toBe(true);
  });

  it('gives READONLY no mutations', async () => {
    const { CaslAbilityFactory } = await import('../src/guards/casl-ability.factory.js');
    const factory = new CaslAbilityFactory();
    const ability = factory.createForRole('READONLY');
    expect(ability.can('read', 'License')).toBe(true);
    expect(ability.can('create', 'License')).toBe(false);
    expect(ability.can('update', 'Customer')).toBe(false);
  });
});
