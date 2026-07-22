import { Module, Global, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Prisma module — the single database access layer.
 *
 * Per master spec §5: "NestJS is the single source of truth for identity
 * and licensing. Nobody else touches the database directly."
 *
 * Per §6: "Prisma 7 — Rust engine replaced with a TypeScript/WASM engine
 * (shipped Nov 2025) — smaller bundles, faster cold starts."
 *
 * Global — every feature module imports PrismaService via DI without
 * re-importing the module.
 */

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule implements OnModuleInit, OnModuleDestroy {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.prisma.$connect();
    Logger.log('📦 Prisma connected', 'PrismaModule');
  }

  async onModuleDestroy() {
    await this.prisma.$disconnect();
  }
}

/**
 * Extended PrismaClient with logging + soft-delete helpers.
 *
 * In production: connection pooling, query logging in dev only,
 * prepared statement caching.
 */
export class PrismaService extends PrismaClient implements OnModuleInit {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: process.env.NODE_ENV === 'development'
        ? ['query', 'error', 'warn']
        : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  /**
   * Run a function inside a DB transaction with serializable isolation.
   * Used for wallet ledger writes (per §10: "Wallet.balanceCents only
   * ever changes inside the same DB transaction that inserts the
   * corresponding WalletTransaction row").
   */
  async tx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.$transaction(fn, {
      isolationLevel: 'Serializable',
      timeout: 10_000,
    });
  }
}
