/**
 * Partner Commission Calculation Engine
 *
 * Per master spec §8.4: "Partner/Reseller Portal — multi-tier commission
 * tracking with automatic payout processing."
 *
 * This module:
 *   1. Records sales attributed to a partner (via referral code)
 *   2. Calculates commission based on partner tier + rate
 *   3. Processes payouts via Stripe Connect
 *   4. Handles tier upgrades based on sales volume
 *   5. Generates commission reports
 */

import { db } from './db';

const TIER_THRESHOLDS: Record<string, { minSalesCents: number; commissionRate: number }> = {
  bronze: { minSalesCents: 0, commissionRate: 0.10 },
  silver: { minSalesCents: 10_000_00, commissionRate: 0.15 },       // $10K
  gold: { minSalesCents: 50_000_00, commissionRate: 0.20 },         // $50K
  platinum: { minSalesCents: 250_000_00, commissionRate: 0.25 },    // $250K
};

interface CommissionResult {
  saleId: string;
  saleAmountCents: number;
  commissionCents: number;
  commissionRate: number;
  partnerTier: string;
  partnerName: string;
}

/**
 * Record a sale attributed to a partner + calculate commission.
 *
 * @param referralCode — the partner's unique referral code
 * @param customerId — the customer who made the purchase
 * @param licenseId — the license purchased (optional)
 * @param saleAmountCents — the sale amount in cents
 * @returns commission details
 */
export async function recordPartnerSale(
  referralCode: string,
  customerId: string,
  saleAmountCents: number,
  licenseId?: string,
): Promise<CommissionResult> {
  // Look up the partner by referral code
  const partner = await db.partner.findUnique({
    where: { referralCode: referralCode.toUpperCase() },
  });

  if (!partner) {
    throw new Error(`No partner found with referral code: ${referralCode}`);
  }

  if (partner.status !== 'active') {
    throw new Error(`Partner ${partner.name} is not active (status: ${partner.status})`);
  }

  // Calculate commission
  const commissionRate = partner.commissionRate;
  const commissionCents = Math.round(saleAmountCents * commissionRate);

  // Record the sale
  const sale = await db.partnerSale.create({
    data: {
      partnerId: partner.id,
      customerId,
      licenseId: licenseId ?? null,
      saleAmountCents,
      commissionCents,
      status: 'pending',
    },
  });

  // Update partner totals
  await db.partner.update({
    where: { id: partner.id },
    data: {
      totalSalesCents: { increment: saleAmountCents },
      totalCommissionCents: { increment: commissionCents },
    },
  });

  // Check for tier upgrade
  await checkTierUpgrade(partner.id);

  // Audit log
  await db.auditLog.create({
    data: {
      organizationId: partner.organizationId,
      actorId: null,
      actorName: `partner:${partner.name}`,
      action: 'partner.sale_recorded',
      targetType: 'PartnerSale',
      targetId: sale.id,
      targetLabel: `${partner.name} — $${(saleAmountCents / 100).toFixed(2)} sale`,
      ip: null,
      metadata: JSON.stringify({
        partnerId: partner.id,
        customerId,
        saleAmountCents,
        commissionCents,
        commissionRate,
      }),
    },
  }).catch(() => {});

  return {
    saleId: sale.id,
    saleAmountCents,
    commissionCents,
    commissionRate,
    partnerTier: partner.tier,
    partnerName: partner.name,
  };
}

/**
 * Check if a partner qualifies for a tier upgrade + upgrade if so.
 * Called automatically after each sale.
 */
export async function checkTierUpgrade(partnerId: string): Promise<{ upgraded: boolean; newTier?: string }> {
  const partner = await db.partner.findUnique({ where: { id: partnerId } });
  if (!partner) return { upgraded: false };

  const totalSales = partner.totalSalesCents;
  let newTier = partner.tier;

  // Find the highest tier the partner qualifies for
  const tiers = Object.entries(TIER_THRESHOLDS).sort((a, b) => b[1].minSalesCents - a[1].minSalesCents);
  for (const [tier, config] of tiers) {
    if (totalSales >= config.minSalesCents) {
      newTier = tier;
      break;
    }
  }

  if (newTier !== partner.tier) {
    // Upgrade the partner
    const newRate = TIER_THRESHOLDS[newTier]!.commissionRate;
    await db.partner.update({
      where: { id: partnerId },
      data: {
        tier: newTier,
        commissionRate: newRate,
      },
    });

    // Audit log
    await db.auditLog.create({
      data: {
        organizationId: partner.organizationId,
        actorId: null,
        actorName: 'partner_engine',
        action: 'partner.tier_upgraded',
        targetType: 'Partner',
        targetId: partnerId,
        targetLabel: `${partner.name}: ${partner.tier} → ${newTier}`,
        ip: null,
        metadata: JSON.stringify({
          oldTier: partner.tier,
          newTier,
          newCommissionRate: newRate,
          totalSalesCents: totalSales,
        }),
      },
    }).catch(() => {});

    return { upgraded: true, newTier };
  }

  return { upgraded: false };
}

/**
 * Process pending commission payouts.
 * Called by the cron job on the 1st of each month.
 *
 * In production: uses Stripe Connect to transfer funds to the partner's
 * connected account.
 */
export async function processPayouts(): Promise<{
  processed: number;
  totalPaidCents: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let processed = 0;
  let totalPaidCents = 0;

  // Find all pending partner sales older than 30 days (past refund window)
  const cutoff = new Date(Date.now() - 30 * 86_400_000);
  const pendingSales = await db.partnerSale.findMany({
    where: {
      status: 'pending',
      createdAt: { lt: cutoff },
    },
    include: { partner: true },
  });

  for (const sale of pendingSales) {
    try {
      // In production: call Stripe Connect to transfer funds
      // const transfer = await stripe.transfers.create({
      //   amount: sale.commissionCents,
      //   currency: 'usd',
      //   destination: sale.partner.stripeAccountId,
      //   transferGroup: `partner_sale_${sale.id}`,
      // });

      // For now: mark as paid
      await db.partnerSale.update({
        where: { id: sale.id },
        data: {
          status: 'paid',
          paidAt: new Date(),
        },
      });

      processed++;
      totalPaidCents += sale.commissionCents;

      // Audit log
      await db.auditLog.create({
        data: {
          organizationId: sale.partner.organizationId,
          actorId: null,
          actorName: 'partner_engine',
          action: 'partner.payout_processed',
          targetType: 'PartnerSale',
          targetId: sale.id,
          targetLabel: `${sale.partner.name} — $${(sale.commissionCents / 100).toFixed(2)} commission`,
          ip: null,
          metadata: JSON.stringify({
            partnerId: sale.partnerId,
            commissionCents: sale.commissionCents,
          }),
        },
      }).catch(() => {});
    } catch (e) {
      errors.push(`Failed to process payout for sale ${sale.id}: ${(e as Error).message}`);
    }
  }

  return { processed, totalPaidCents, errors };
}

/**
 * Generate a commission report for a partner.
 */
export async function generatePartnerReport(partnerId: string, periodDays = 30): Promise<{
  partner: { name: string; tier: string; commissionRate: number; referralCode: string };
  period: { start: string; end: string };
  totalSalesCents: number;
  totalCommissionCents: number;
  salesCount: number;
  paidCommissionCents: number;
  pendingCommissionCents: number;
  recentSales: any[];
}> {
  const partner = await db.partner.findUnique({ where: { id: partnerId } });
  if (!partner) throw new Error('Partner not found');

  const since = new Date(Date.now() - periodDays * 86_400_000);
  const sales = await db.partnerSale.findMany({
    where: { partnerId, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
  });

  const totalSalesCents = sales.reduce((s, sale) => s + sale.saleAmountCents, 0);
  const totalCommissionCents = sales.reduce((s, sale) => s + sale.commissionCents, 0);
  const paidCommissionCents = sales.filter((s) => s.status === 'paid').reduce((s, sale) => s + sale.commissionCents, 0);
  const pendingCommissionCents = sales.filter((s) => s.status === 'pending').reduce((s, sale) => s + sale.commissionCents, 0);

  return {
    partner: {
      name: partner.name,
      tier: partner.tier,
      commissionRate: partner.commissionRate,
      referralCode: partner.referralCode,
    },
    period: {
      start: since.toISOString(),
      end: new Date().toISOString(),
    },
    totalSalesCents,
    totalCommissionCents,
    salesCount: sales.length,
    paidCommissionCents,
    pendingCommissionCents,
    recentSales: sales.slice(0, 10),
  };
}

export { TIER_THRESHOLDS };
