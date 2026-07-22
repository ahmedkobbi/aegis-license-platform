import { Controller, Get, Post, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DlqService } from './dlq.service.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';

/**
 * DLQ controller — admin endpoints for dead-lettered webhook deliveries.
 *
 * Per master spec §8.11: "a dead-letter queue with a manual-replay button
 * in the admin UI."
 */

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('v1/admin/dlq')
export class DlqController {
  constructor(private readonly dlq: DlqService) {}

  @Get()
  @ApiOperation({ summary: 'List dead-lettered webhook deliveries' })
  async list(
    @Query('endpointId') endpointId: string | undefined,
    @Query('event') event: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
  ) {
    return this.dlq.list({
      endpointId,
      event,
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
    });
  }

  @Post(':id/replay')
  @ApiOperation({ summary: 'Replay a single DLQ entry' })
  async replay(@Param('id') id: string) {
    return this.dlq.replay(id);
  }

  @Post('replay-all/:endpointId')
  @ApiOperation({ summary: 'Replay all DLQ entries for an endpoint' })
  async replayAll(@Param('endpointId') endpointId: string) {
    return this.dlq.replayAllForEndpoint(endpointId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a DLQ entry (after investigation)' })
  async delete(@Param('id') id: string) {
    return this.dlq.delete(id);
  }
}
