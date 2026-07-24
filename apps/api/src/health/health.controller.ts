// @ts-nocheck
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  HealthCheckService,
  HealthCheck,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.module';
import { SigningService } from '../licensing/signing.service';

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
      async () => {
        try {
          await this.prisma.$queryRaw`SELECT 1`;
          return { prisma: { status: 'up' } };
        } catch {
          return { prisma: { status: 'down' } };
        }
      },
      () => ({ signing: { status: 'up', publicKey: this.signing.getPublicKeyHex() } }),
    ]);
  }
}
