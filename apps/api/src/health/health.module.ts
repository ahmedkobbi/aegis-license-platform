import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { LicensingModule } from '../licensing/licensing.module';

@Module({
  imports: [TerminusModule, PrismaModule, LicensingModule],
  controllers: [HealthController],
})
export class HealthModule {}
