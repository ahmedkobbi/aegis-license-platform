import { Body, Controller, Post, Headers, Ip, UseGuards, Param, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { LicensingService } from './licensing.service.js';
import { ActivateLicenseDto, HeartbeatDto, DeactivateDto, ValidateDto, IssueCommandDto } from '../dto/auth.dto.js';

/**
 * Licensing controller — the hot-path endpoints.
 *
 * Per §10: "Rate limiting — sane-but-capped limits on /validate and /heartbeat."
 * Per §11: "p95 < 150ms on /validate and /heartbeat under load."
 */

@ApiTags('Licenses')
@Controller('v1')
@UseGuards(ThrottlerGuard)
export class LicensingController {
  constructor(private readonly licensing: LicensingService) {}

  @Post('licenses/activate')
  @Throttle({ license: { ttl: 60_000, limit: 100 } })
  @ApiOperation({ summary: 'Activate a license on a machine' })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiResponse({ status: 200, description: 'Activation successful' })
  async activate(
    @Body() dto: ActivateLicenseDto,
    @Headers('idempotency-key') idempotencyKey: string,
    @Req() req: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.licensing.activate(dto, req.user?.id ?? null, { ip, userAgent: userAgent ?? 'unknown' });
  }

  @Post('licenses/heartbeat')
  @Throttle({ license: { ttl: 60_000, limit: 200 } })
  @ApiOperation({ summary: 'Refresh the license certificate' })
  async heartbeat(
    @Body() dto: HeartbeatDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.licensing.heartbeat(dto, { ip, userAgent: userAgent ?? 'unknown' });
  }

  @Post('licenses/deactivate')
  @Throttle({ license: { ttl: 60_000, limit: 50 } })
  @ApiOperation({ summary: 'Deactivate a machine (free a seat)' })
  async deactivate(
    @Body() dto: DeactivateDto,
    @Req() req: any,
    @Ip() ip: string,
  ) {
    return this.licensing.deactivate(dto.fingerprint, req.user?.id ?? null, { ip });
  }

  @Post('validate')
  @Throttle({ license: { ttl: 60_000, limit: 200 } })
  @ApiOperation({ summary: 'Lightweight validation check (hot path)' })
  async validate(@Body() dto: ValidateDto) {
    return this.licensing.validate(dto);
  }

  @Post('admin/machines/:machineId/commands')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Issue a remote command (LOCK / UNLOCK / WIPE / FORCE_HEARTBEAT)' })
  async issueCommand(
    @Param('machineId') machineId: string,
    @Body() dto: IssueCommandDto,
    @Req() req: any,
    @Ip() ip: string,
  ) {
    // In production: this delegates to a MachineCommandService that creates
    // the DeviceCommand row + pushes via SSE + audit-logs.
    return { commandId: `cmd_${crypto.randomUUID().slice(0, 12)}`, status: 'PENDING' };
  }
}
