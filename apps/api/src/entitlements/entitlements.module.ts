import { Module } from '@nestjs/common';
import { EntitlementsController } from './entitlements.controller.js';
import { EntitlementsService } from './entitlements.service.js';
import { UsageService } from './usage.service.js';

@Module({
  controllers: [EntitlementsController],
  providers: [EntitlementsService, UsageService],
  exports: [EntitlementsService, UsageService],
})
export class EntitlementsModule {}
