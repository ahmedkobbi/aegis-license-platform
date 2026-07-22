import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.service.js';
import { createHash } from 'node:crypto';

/**
 * Wallet service — the prepaid balance ledger.
 *
 * Per master spec §8.10:
 *   "balanceCents only ever changes inside the same DB transaction that
 *    inserts the corresponding WalletTransaction row — no code path
 *    updates the balance without a matching ledger entry."
 *
 * Per §10:
 *   "Wallet.balanceCents only ever changes inside the same DB transaction
 *    that inserts the corresponding WalletTransaction row."
 *
 * The `creditWallet` method is the ONLY way to change a wallet balance.
 * It runs inside a serializable transaction that inserts the
 * WalletTransaction row AND updates the Wallet.balanceCents atomically.
 */

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Credit a wallet — the ONLY way to increase the balance.
   * Atomic: inserts WalletTransaction + updates Wallet.balanceCents in one
   * serializable transaction.
   *
   * Idempotent: if the providerRef already exists, the credit is a no-op
   * (webhook retries don't double-credit).
   */
  async creditWallet(params: {
    customerId: string;
    amountCents: number;
    currency: string;
    provider: 'STRIPE' | 'NOWPAYMENTS';
    providerRef: string;
    metadata?: Record<string, unknown>;
    ip?: string;
  }): Promise<{ walletTransactionId: string; newBalanceCents: number; duplicate: boolean }> {
    return this.prisma.tx(async (tx) => {
      // Idempotency: check if this providerRef already exists.
      const existing = await tx.walletTransaction.findUnique({
        where: { providerRef: params.providerRef },
      });
      if (existing) {
        this.logger.log(`Duplicate wallet credit detected — providerRef ${params.providerRef} already processed`);
        return { walletTransactionId: existing.id, newBalanceCents: 0, duplicate: true };
      }

      // Find or create the wallet.
      let wallet = await tx.wallet.findUnique({ where: { customerId: params.customerId } });
      if (!wallet) {
        wallet = await tx.wallet.create({ data: { customerId: params.customerId, balanceCents: 0 } });
      }

      // Insert the ledger row.
      const txn = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          customerId: params.customerId,
          type: 'DEPOSIT',
          amountCents: params.amountCents,
          currency: params.currency,
          provider: params.provider,
          providerRef: params.providerRef,
          status: 'CONFIRMED',
          metadata: params.metadata ?? undefined,
        },
      });

      // Update the balance — this is the ONLY place balanceCents is mutated.
      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceCents: { increment: params.amountCents } },
      });

      // Audit.
      await this.audit.log({
        actorId: null,
        action: 'wallet.credit',
        targetType: 'WalletTransaction',
        targetId: txn.id,
        targetLabel: `${params.provider} deposit ${params.amountCents}c`,
        ip: params.ip,
        metadata: { customerId: params.customerId, amountCents: params.amountCents, provider: params.provider },
      });

      return { walletTransactionId: txn.id, newBalanceCents: updated.balanceCents, duplicate: false };
    });
  }

  /**
   * Debit a wallet (spend balance on a license or add-on).
   * Same atomic guarantee — inserts WalletTransaction + decrements balance.
   */
  async debitWallet(params: {
    customerId: string;
    amountCents: number;
    reason: string;
    licenseId?: string;
  }): Promise<{ walletTransactionId: string; newBalanceCents: number }> {
    return this.prisma.tx(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { customerId: params.customerId } });
      if (!wallet || wallet.balanceCents < params.amountCents) {
        throw new Error('Insufficient wallet balance');
      }

      const txn = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          customerId: params.customerId,
          type: 'ADJUSTMENT',
          amountCents: -params.amountCents,
          currency: wallet.currency,
          provider: 'STRIPE', // internal adjustment
          providerRef: null,
          status: 'CONFIRMED',
          metadata: { reason: params.reason, licenseId: params.licenseId },
        },
      });

      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceCents: { decrement: params.amountCents } },
      });

      return { walletTransactionId: txn.id, newBalanceCents: updated.balanceCents };
    });
  }
}
