import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './prisma/prisma.module';
import { IdentityModule } from './identity/identity.module';
import { LicensingModule } from './licensing/licensing.module';
import { BillingModule } from './billing/billing.module';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { EntitlementsModule } from './entitlements/entitlements.module';
import { HealthModule } from './health/health.module';
import { QueuesModule } from './queues/queues.module';
import { RealtimeModule } from './realtime/realtime.module';
import { AegisI18nModule } from './i18n/i18n.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { DlqModule } from './dlq/dlq.module';
import { GlobalExceptionFilter } from './common/exception.filter';
import { AuditInterceptor } from './audit/audit.interceptor';

/**
 * Root application module — modular monolith.
 *
 * Per master spec §5: "This is a modular monolith, not microservices — one
 * NestJS app with clean module boundaries (identity/, licensing/, billing/,
 * notifications/, audit/). Split a module into its own service later only
 * if scale genuinely demands it."
 */

@Module({
  imports: [
    // ── Config ──────────────────────────────────────────────────────────
    ConfigModule.forRoot({ isGlobal: true }),

    // ── Structured logging (pino) ───────────────────────────────────────
    // Per §6: "nestjs-pino (structured JSON, correlation IDs)"
    LoggerModule.forRoot({
      pinoHttp: {
        transport: process.env.NODE_ENV !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:standard' } }
          : undefined,
        serializers: {
          req: (req) => ({
            id: req.id,
            method: req.method,
            url: req.url,
            remoteAddress: req.remoteAddress,
          }),
        },
        customProps: (req: any) => ({
          requestId: req.id,
          correlationId: req.headers?.['x-correlation-id'],
        }),
      },
    }),

    // ── Rate limiting ───────────────────────────────────────────────────
    // Per §10: "Rate limiting (@nestjs/throttler + Valkey/Redis)"
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 300 },
      { name: 'auth', ttl: 60_000, limit: 10 },
      { name: 'license', ttl: 60_000, limit: 200 },
    ]),

    // ── Background jobs (BullMQ) ────────────────────────────────────────
    // Per §6: "BullMQ (@nestjs/bullmq) — expiry sweeps, webhook retries,
    // email dispatch, usage rollups."
    BullModule.forRoot as any({
      connection: {
        url: process.env.REDIS_URL ?? 'redis://localhost:6379', connection: process.env.REDIS_URL ? undefined : { maxRetriesPerRequest: 1 },
      },
    }),

    // ── Feature modules ─────────────────────────────────────────────────
    PrismaModule,
    IdentityModule,
    LicensingModule,
    BillingModule,
    AuditModule,
    NotificationsModule,
    EntitlementsModule,
    HealthModule,
    QueuesModule,
    RealtimeModule,
    AegisI18nModule,
    SubscriptionModule,
    DlqModule,
  ],
  providers: [
    // Global exception filter — never leak stack traces in production.
    // Per §10: "Generic error responses in production — never leak stack
    // traces, SQL, or internal paths to a client."
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },

    // Global audit interceptor — automatically logs every sensitive mutation.
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },

    // Global throttle guard — every route is rate-limited by default.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
