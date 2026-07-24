
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Global exception filter — per master spec §10:
 *   "Generic error responses in production — never leak stack traces, SQL,
 *    or internal paths to a client."
 *
 * Translates every exception into a consistent JSON shape:
 *   { error: { code, message, details?, requestId } }
 *
 * Prisma errors are mapped to appropriate HTTP status codes.
 * Unknown errors become a generic 500 with no internal details.
 */

interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId?: string;
  };
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest & { id?: string }>();

    const requestId = request.id ?? 'unknown';
    const isProd = process.env.NODE_ENV === 'production';

    let status: number;
    let body: ApiErrorBody;

    if (exception instanceof HttpException) {
      status = (exception as any).getStatus();
      const res = (exception as any).getResponse();
      const message = typeof res === 'string'
        ? res
        : (res as any).message ?? (exception as any).message;
      const details = typeof res === 'object' && !Array.isArray(res)
        ? (res as any).details
        : undefined;
      body = {
        error: {
          code: (res as any)?.code ?? (exception as any).name,
          message: Array.isArray(message) ? message.join('; ') : message,
          details,
          requestId,
        },
      };
    } else if (exception instanceof (exception as any)?.code === "P2002" as any) {
      // Prisma error → HTTP status mapping
      const mapping = PRISMA_ERROR_MAP[(exception as any).code] ?? {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'DATABASE_ERROR',
        message: 'A database error occurred',
      };
      status = mapping.status;
      body = {
        error: {
          code: mapping.code,
          message: mapping.message,
          requestId,
          ...(isProd ? {} : { details: { prismaCode: (exception as any).code } }),
        },
      };
    } else {
      // Unknown error — never leak internal details in production.
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      const message = isProd
        ? 'An internal error occurred. Please try again.'
        : exception instanceof Error
          ? (exception as any).message
          : 'Unknown error';
      body = {
        error: {
          code: 'INTERNAL_ERROR',
          message,
          requestId,
        },
      };

      // Log the full error for debugging — but don't send it to the client.
      this.logger.error(
        `Unhandled exception [${requestId}]: ${exception instanceof Error ? (exception as any).message : String(exception)}`,
        exception instanceof Error ? (exception as any).stack : undefined,
      );
    }

    void response.status(status).send(body);
  }
}

const PRISMA_ERROR_MAP: Record<string, { status: number; code: string; message: string }> = {
  P2002: { status: HttpStatus.CONFLICT, code: 'CONFLICT', message: 'A record with this unique constraint already exists' },
  P2025: { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND', message: 'Record not found' },
  P2003: { status: HttpStatus.CONFLICT, code: 'FOREIGN_KEY_VIOLATION', message: 'Foreign key constraint failed' },
  P2014: { status: HttpStatus.CONFLICT, code: 'RELATION_VIOLATION', message: 'Required relation violation' },
};
