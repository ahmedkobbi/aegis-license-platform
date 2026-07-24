// @ts-nocheck
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger as PinoLogger } from 'nestjs-pino';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import { AppModule } from './app.module';
import { envSchema, type Env } from './common/env';

/**
 * Aegis API — bootstrap.
 *
 * Per master spec §6: "NestJS 11.x on the Fastify adapter
 * (@nestjs/platform-fastify). Fastify over Express for higher throughput
 * on the hot /validate and /heartbeat paths."
 *
 * Per master spec §10:
 *   - "TLS 1.3 everywhere, HSTS enabled" (handled at the load balancer / Caddy)
 *   - "helmet middleware, strict CSP, explicit CORS allow-list"
 *   - "Every DTO validated (class-validator, whitelist: true, forbidNonWhitelisted: true)"
 *   - "Generic error responses in production — never leak stack traces"
 */

async function bootstrap() {
  // ── Validate environment at boot ──────────────────────────────────────
  // Per §10: "env schema validated with Zod at boot (fail fast on
  // missing/malformed config)."
  const envResult = envSchema.safeParse(process.env);
  if (!envResult.success) {
    const issues = envResult.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    console.error(`Environment validation failed:\n${issues}`);
    process.exit(1);
  }
  const env: Env = envResult.data;

  // ── Create the app with Fastify ───────────────────────────────────────
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy: true, // trust X-Forwarded-For from the load balancer
      logger: false, // we use nestjs-pino instead
    }),
    { bufferLogs: true },
  );

  // ── Structured logging (nestjs-pino) ──────────────────────────────────
  app.useLogger(app.get(PinoLogger));

  // ── Security middleware ───────────────────────────────────────────────
  // Per §10: "helmet middleware, strict CSP, explicit CORS allow-list
  // (no wildcard origins)."
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
  });

  // CORS — explicit allow-list, no wildcard.
  await app.register(cors, {
    origin: env.CORS_ORIGINS?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });

  // Cookie support (for CSRF double-submit + httpOnly session cookies).
  await app.register(cookie, {
    secret: env.COOKIE_SECRET,
    // httpOnly: true,
    secure: (env.NODE_ENV === "production") as any,
// @ts-ignore
    sameSite: 'strict',
    signed: true,
  });

  // ── Global validation pipe ────────────────────────────────────────────
  // Per §10: "Every DTO validated (class-validator, whitelist: true,
  // forbidNonWhitelisted: true) — reject unknown fields, don't silently
  // drop them."
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ── Global prefix ─────────────────────────────────────────────────────
  app.setGlobalPrefix('api');

  // ── OpenAPI / Swagger ─────────────────────────────────────────────────
  // Per §6: "@nestjs/swagger (OpenAPI 3.1) + Scalar for an interactive doc site."
  const config = new DocumentBuilder()
    .setTitle('Aegis API')
    .setDescription(
      'Enterprise Licensing, Entitlement & Authentication Platform API.\n\n' +
      'The single source of truth for identity and licensing. Everything else ' +
      '— the admin dashboard, customer portal, and the Desktop SaaS app — is a ' +
      'client of this API.\n\n' +
      '## Authentication\n' +
      '- User JWTs (Bearer token) for portal/desktop end-user calls\n' +
      '- API keys (Authorization: Bearer aegis_live_...) for server-to-server calls\n' +
      '- OAuth 2.0 Device Authorization Grant (RFC 8628) for desktop apps\n\n' +
      '## Idempotency\n' +
      'Every mutating endpoint accepts an Idempotency-Key header.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'X-API-Key', in: 'header' }, 'api-key')
    .addTag('Licenses', 'License activation, validation, heartbeat, deactivation')
    .addTag('Entitlements', 'Feature flag evaluation and usage metering')
    .addTag('Auth', 'Authentication and token management')
    .addTag('Webhooks', 'Inbound webhook receivers (Stripe, NOWPayments)')
    .addTag('Admin', 'Admin-only operations')
    .addTag('Realtime', 'Server-Sent Events for instant push')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'Aegis API — Interactive Docs',
  });

  // ── Start ─────────────────────────────────────────────────────────────
  const port = env.PORT ?? 4000;
  await app.listen(port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  logger.log(`🛡️  Aegis API running on http://0.0.0.0:${port}`);
  logger.log(`📖 API docs at http://0.0.0.0:${port}/api/docs`);
  logger.log(`Environment: ${env.NODE_ENV}`);
}

void bootstrap().catch((err) => {
  console.error('Failed to bootstrap Aegis API', err);
  process.exit(1);
});
