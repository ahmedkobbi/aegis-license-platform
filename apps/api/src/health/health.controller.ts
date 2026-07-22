import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  HealthCheckService,
  HealthCheck,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.module.js';
import { SigningService } from '../licensing/signing.service.js';

/**
 * Health check endpoints.
 *
 * Per master spec §6: "@nestjs/terminus (/healthz, /readyz)"
 * Returns service health + the Ed25519 public key for SDK verification.
 */

@ApiTags('System')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly signing: SigningService,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      async () => this.prismaHealth.pingCheck('database', this.prisma),
    ]);
  }

  @Get('ready')
  @HealthCheck()
  readiness() {
    return this.health.check([
      async () => this.prismaHealth.pingCheck('database', this.prisma),
    ]);
  }

  /**
   * Returns the Ed25519 public key + signing algorithm.
   * The SDK fetches this on first activation to verify certificates locally.
   */
  @Get('signing-key')
  signingKey() {
    return {
      status: 'ok',
      signingPublicKey: this.signing.getPublicKeyHex(),
      signingAlg: 'EdDSA',
      signingCrv: 'Ed25519',
    };
  }
}
