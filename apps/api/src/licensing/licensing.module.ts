import { Module } from '@nestjs/common';
import { LicensingController } from './licensing.controller';
import { LicensingService } from './licensing.service';
import { SigningService } from './signing.service';
import { FraudHeuristicsService } from './fraud-heuristics.service';

@Module({
  controllers: [LicensingController],
  providers: [LicensingService, SigningService, FraudHeuristicsService],
  exports: [LicensingService, SigningService, FraudHeuristicsService],
})
export class LicensingModule {}
