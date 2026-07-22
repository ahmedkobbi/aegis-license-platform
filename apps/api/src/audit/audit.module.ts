import { Module, Global } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { AuditInterceptor } from './audit.interceptor.js';

/**
 * Audit module — per master spec §8.9:
 *   "Immutable, append-only audit log for every sensitive action."
 *
 * Per §10:
 *   "Append-only audit log; never allow an UPDATE/DELETE on AuditLog rows
 *    from the app layer."
 *
 * Global — every module can call AuditService.log() without importing.
 */

@Global()
@Module({
  providers: [AuditService, AuditInterceptor],
  exports: [AuditService],
})
export class AuditModule {}
