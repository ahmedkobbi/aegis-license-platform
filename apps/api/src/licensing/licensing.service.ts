import { Injectable, NotFoundException, ConflictException, ForbiddenException, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module.js';
import { SigningService, type LicenseCertificatePayload } from './signing.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { ActivateLicenseDto, HeartbeatDto, ValidateDto } from '../dto/auth.dto.js';

/**
 * Licensing service — the core licensing engine.
 *
 * Per master spec §8.2:
 *   - License key generation: AEGIS-XXXX-XXXX-XXXX-XXXX (cryptographically random)
 *   - Policies define: type, duration, max activations, grace period, heartbeat interval, entitlements
 *   - Signed offline certificates (Ed25519/JWT, EdDSA) issued on activation + heartbeat
 *   - Lifecycle states: PENDING → ACTIVE/TRIAL → EXPIRED/SUSPENDED/REVOKED/BANNED
 *
 * Per §8.3:
 *   - Activation binds a license to a hashed fingerprint
 *   - Self-service deactivation (rate-limited)
 *   - Offline verification (SDK-side) + heartbeat (server-side refresh)
 *   - Clock-rollback detection (SDK-side)
 */

@Injectable()
export class LicensingService {
  private readonly logger = new Logger(LicensingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly signing: SigningService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Activate a license on a machine.
   * Issues a signed offline certificate the SDK verifies locally.
   */
  async activate(dto: ActivateLicenseDto, userId: string | null, ctx: { ip: string; userAgent: string }) {
    const license = await this.prisma.license.findUnique({
      where: { key: dto.licenseKey },
      include: { policy: true, customer: true },
    });
    if (!license) {
      throw new NotFoundException(`No license found for key ${dto.licenseKey}`);
    }

    // Check license state.
    this.assertActivatable(license.status);

    // Check seat count.
    const maxActivations = license.policy.maxActivations;
    const existingMachines = await this.prisma.machine.findMany({
      where: { licenseId: license.id, deactivatedAt: null, fingerprint: { not: dto.fingerprint } },
    });
    const alreadyActivated = await this.prisma.machine.findFirst({
      where: { licenseId: license.id, fingerprint: dto.fingerprint, deactivatedAt: null },
    });

    if (!alreadyActivated && existingMachines.length >= maxActivations) {
      throw new ConflictException(`All ${maxActivations} seats for this license are in use`);
    }

    // Create or update the machine binding.
    const machine = alreadyActivated ?? await this.prisma.machine.create({
      data: {
        licenseId: license.id,
        fingerprint: dto.fingerprint,
        name: dto.machineName,
        os: dto.os,
        appVersion: dto.appVersion,
      },
    });

    // Update lastSeen.
    await this.prisma.machine.update({
      where: { id: machine.id },
      data: { lastSeenAt: new Date() },
    });

    // Sign the certificate.
    const now = Math.floor(Date.now() / 1000);
    const expiresAt = license.expiresAt
      ? Math.floor(license.expiresAt.getTime() / 1000)
      : now + 365 * 86_400;

    const payload: LicenseCertificatePayload = {
      iss: process.env.WEBAUTHN_ORIGIN ?? 'https://api.aegis-demo.io',
      sub: license.id,
      cust: license.customerId,
      fp: dto.fingerprint,
      ent: license.policy.entitlements as LicenseCertificatePayload['ent'],
      iat: now,
      exp: expiresAt,
      nonce: randomUUID(),
    };

    const certificate = this.signing.signLicenseCertificate(payload);

    // Audit.
    await this.audit.log({
      actorId: userId,
      action: 'machine.activated',
      targetType: 'Machine',
      targetId: machine.id,
      targetLabel: dto.machineName,
      ip: ctx.ip,
      metadata: { licenseId: license.id, fingerprint: dto.fingerprint.slice(0, 16) + '...', os: dto.os },
    });

    return {
      activationId: `act_${randomUUID().slice(0, 12)}`,
      certificate,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      entitlements: license.policy.entitlements,
      nextHeartbeatBy: new Date((now + license.policy.heartbeatHours * 3600) * 1000).toISOString(),
      license: {
        id: license.id,
        key: license.key,
        status: license.status,
        product: license.policy.productId,
        customer: license.customer.email,
      },
      signingPublicKey: this.signing.getPublicKeyHex(),
    };
  }

  /**
   * Heartbeat — re-validate + refresh the certificate.
   * Returns a new certificate + any pending remote commands.
   */
  async heartbeat(dto: HeartbeatDto, ctx: { ip: string; userAgent: string }) {
    // Verify the certificate.
    const payload = this.signing.verifyLicenseCertificate(dto.certificate, dto.fingerprint);
    if (!payload) {
      throw new ForbiddenException('Invalid certificate');
    }

    const license = await this.prisma.license.findUnique({
      where: { id: payload.sub },
      include: { policy: true },
    });
    if (!license) {
      throw new NotFoundException('License not found');
    }

    // Check for revocation/suspension (reflected on next heartbeat per §9.2).
    this.assertActivatable(license.status);

    // Find + update the machine.
    const machine = await this.prisma.machine.findFirst({
      where: { licenseId: license.id, fingerprint: dto.fingerprint },
    });
    if (machine) {
      await this.prisma.machine.update({
        where: { id: machine.id },
        data: { lastSeenAt: new Date() },
      });
    }

    // Check for pending remote commands (LOCK/WIPE — per §9.4).
    const pendingCommands = await this.prisma.deviceCommand.findMany({
      where: { machineId: machine?.id, status: 'PENDING' },
      take: 1,
    });

    // Issue a refreshed certificate (new nonce — defeats replay).
    const now = Math.floor(Date.now() / 1000);
    const expiresAt = license.expiresAt
      ? Math.floor(license.expiresAt.getTime() / 1000)
      : now + 365 * 86_400;

    const refreshedPayload: LicenseCertificatePayload = {
      ...payload,
      iat: now,
      exp: expiresAt,
      nonce: randomUUID(),
    };
    const refreshedCertificate = this.signing.signLicenseCertificate(refreshedPayload);

    return {
      certificate: refreshedCertificate,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      nextHeartbeatBy: new Date((now + license.policy.heartbeatHours * 3600) * 1000).toISOString(),
      pendingCommand: pendingCommands[0] ?? null,
      licenseStatus: license.status,
      entitlements: license.policy.entitlements,
    };
  }

  /**
   * Deactivate a machine (free a seat). Idempotent.
   * Per §8.3: "rate-limited/cooldown-protected against seat-cycling abuse."
   */
  async deactivate(fingerprint: string, userId: string | null, ctx: { ip: string }) {
    const machine = await this.prisma.machine.findFirst({
      where: { fingerprint, deactivatedAt: null },
    });

    if (!machine) {
      // Idempotent — already deactivated is a 200, not a 404.
      return { deactivated: false, reason: 'Machine was not active' };
    }

    await this.prisma.machine.update({
      where: { id: machine.id },
      data: { deactivatedAt: new Date() },
    });

    await this.audit.log({
      actorId: userId,
      action: 'machine.deactivated',
      targetType: 'Machine',
      targetId: machine.id,
      targetLabel: machine.name ?? machine.id,
      ip: ctx.ip,
      metadata: { fingerprint: fingerprint.slice(0, 16) + '...' },
    });

    return { deactivated: true, machineId: machine.id, deactivatedAt: new Date().toISOString() };
  }

  /**
   * Lightweight validation — the hot path (called on every app launch).
   * Per §11: "p95 < 150ms on /validate."
   * Does NOT issue a new certificate — that's heartbeat's job.
   */
  async validate(dto: ValidateDto) {
    const license = await this.prisma.license.findUnique({
      where: { key: dto.licenseKey },
      select: { id: true, status: true, expiresAt: true },
    });

    if (!license) {
      throw new NotFoundException('License not found');
    }

    const VALID_STATES = ['ACTIVE', 'TRIAL'];
    if (!VALID_STATES.includes(license.status)) {
      return { valid: false, status: license.status, reason: `License is ${license.status}` };
    }

    if (license.expiresAt && license.expiresAt < new Date()) {
      return { valid: false, status: 'EXPIRED', reason: 'License has expired' };
    }

    return { valid: true, status: license.status, expiresAt: license.expiresAt?.toISOString() ?? null };
  }

  private assertActivatable(status: string): void {
    switch (status) {
      case 'BANNED':
        throw new ForbiddenException('This license has been banned for tamper violations');
      case 'REVOKED':
        throw new ForbiddenException('This license has been revoked');
      case 'SUSPENDED':
        throw new ForbiddenException('This license is suspended');
      case 'EXPIRED':
        throw new ForbiddenException('This license has expired');
    }
  }
}
