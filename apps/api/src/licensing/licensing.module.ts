import { Module } from '@nestjs/common';
import { LicensingController } from './licensing.controller.js';
import { LicensingService } from './licensing.service.js';
import { SigningService } from './signing.service.js';
import { FraudHeuristicsService } from './fraud-heuristics.service.js';

@Module({
  controllers: [LicensingController],
  providers: [LicensingService, SigningService, FraudHeuristicsService],
  exports: [LicensingService, SigningService, FraudHeuristicsService],
})
export class LicensingModule {}
