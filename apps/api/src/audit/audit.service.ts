import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * Audit service — writes immutable, append-only log entries.
 *
 * Per master spec §10:
 *   "Append-only audit log; never allow an UPDATE/DELETE on AuditLog rows
 *    from the app layer."
 *
 * In production: the Prisma schema grants the app role INSERT + SELECT only
 * on AuditLog — no UPDATE or DELETE is possible from the application layer.
 * A Postgres GRANT enforces this at the database level.
 */

export interface AuditLogEntry {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel?: string;
  ip?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Write an audit log entry. Fire-and-forget — never blocks the request.
   */
  async log(entry: AuditLogEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: entry.actorId,
          action: entry.action,
          targetType: entry.targetType,
          targetId: entry.targetId,
          targetLabel: entry.targetLabel,
          ip: entry.ip,
          metadata: entry.metadata ?? undefined,
        },
      });
    } catch (e) {
      // Never let an audit-log failure break the request.
      this.logger.error(`Failed to write audit log: ${(e as Error).message}`);
    }
  }
}
