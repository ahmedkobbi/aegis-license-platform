import { Module } from '@nestjs/common';
import { EntitlementsController } from './entitlements.controller';
import { EntitlementsService } from './entitlements.service';
import { UsageService } from './usage.service';

@Module({
  controllers: [EntitlementsController],
  providers: [EntitlementsService, UsageService],
  exports: [EntitlementsService, UsageService],
})
export class EntitlementsModule {}
