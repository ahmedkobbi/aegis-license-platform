import { Module } from '@nestjs/common';
import { LicensingController } from './licensing.controller.js';
import { LicensingService } from './licensing.service.js';
import { SigningService } from './signing.service.js';

@Module({
  controllers: [LicensingController],
  providers: [LicensingService, SigningService],
  exports: [LicensingService, SigningService],
})
export class LicensingModule {}
