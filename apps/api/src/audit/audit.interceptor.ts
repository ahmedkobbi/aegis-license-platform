import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import type { FastifyRequest } from 'fastify';
import { AuditService } from './audit.service.js';

/**
 * Audit interceptor — automatically logs every route decorated with
 * @AuditAction(). This is how we ensure no sensitive mutation goes
 * un-logged.
 *
 * Usage in a controller:
 *   @Post('licenses/issue')
 *   @AuditAction('license.issue', 'License')
 *   async issueLicense() { ... }
 *
 * The interceptor writes the audit log AFTER the handler succeeds (so we
 * can include the response's targetId). If the handler throws, no audit
 * entry is written (the exception filter handles error logging).
 */

export const AUDIT_ACTION_KEY = 'auditAction';
export const AUDIT_SUBJECT_KEY = 'auditSubject';

export interface AuditActionMeta {
  action: string;
  subject: string;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly audit: AuditService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditActionMeta | undefined>(
      AUDIT_ACTION_KEY,
      context.getHandler(),
    );

    if (!meta) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: { id: string } }>();

    return next.handle().pipe(
      tap((response) => {
        // Fire-and-forget — don't block the response.
        void this.audit.log({
          actorId: request.user?.id ?? null,
          action: meta.action,
          targetType: meta.subject,
          targetId: (response as any)?.id ?? (response as any)?.data?.id ?? 'unknown',
          targetLabel: (response as any)?.key ?? (response as any)?.data?.key,
          ip: request.ip,
          metadata: {
            method: request.method,
            url: request.url,
            statusCode: 200,
          },
        });
      }),
    );
  }
}
