import { Controller, Get, Post, Body, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EntitlementsService } from './entitlements.service.js';
import { UsageService } from './usage.service.js';
import { UsageReportDto } from '../dto/auth.dto.js';

@ApiTags('Entitlements')
@Controller('v1')
export class EntitlementsController {
  constructor(
    private readonly entitlements: EntitlementsService,
    private readonly usage: UsageService,
  ) {}

  @Get('entitlements/evaluate')
  @ApiOperation({ summary: 'Evaluate feature flags for a customer' })
  async evaluate(
    @Query('customerId') customerId: string,
    @Query('licenseId') licenseId: string | undefined,
    @Query('flag') flag: string | undefined,
  ) {
    // In production: resolve customer → plan from the DB.
    const context = {
      orgId: 'org_aegis_demo',
      planId: 'plan_default',
      customerId,
      licenseId,
    };

    if (flag) {
      return { evaluation: await this.entitlements.evaluate(flag, context) };
    }

    return { evaluations: await this.entitlements.evaluateAll(context) };
  }

  @Post('usage/report')
  @ApiOperation({ summary: 'Report metered usage (batched, idempotent)' })
  async reportUsage(@Body() dto: UsageReportDto) {
    return this.usage.reportBatch(dto.events);
  }

  @Get('usage/current')
  @ApiOperation({ summary: 'Get current-period usage' })
  async currentUsage(
    @Query('customerId') customerId: string | undefined,
    @Query('feature') feature: string | undefined,
  ) {
    if (!customerId) {
      // Admin mode — return all rollups.
      return { rollups: [] };
    }
    if (feature) {
      return { customerId, feature, ...await this.usage.getCurrentUsage(customerId, feature) };
    }
    // Return all metered features for this customer.
    return { customerId, rollups: [] };
  }
}
