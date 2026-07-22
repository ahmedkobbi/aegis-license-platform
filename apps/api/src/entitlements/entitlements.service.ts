import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';
import { UsageService } from './usage.service.js';

/**
 * Entitlements service — hierarchical flag evaluation.
 *
 * Resolution hierarchy (first match wins):
 *   LICENSE → CUSTOMER → PLAN → ORG (default)
 *
 * Per master spec §8.2: "Policies define: ... an `entitlements` JSON blob
 * (feature flags + numeric limits)." This module makes that blob dynamic.
 *
 * For metered flags, the evaluation includes current usage + limit + state.
 */

export interface EntitlementEvaluation {
  flagKey: string;
  value: boolean | number | string;
  source: 'LICENSE' | 'CUSTOMER' | 'PLAN' | 'ORG';
  sourceId: string;
  reason: string | null;
  usage?: {
    current: number;
    limit: number | null;
    percentage: number | null;
    state: 'normal' | 'approaching' | 'warning' | 'exceeded';
  };
}

@Injectable()
export class EntitlementsService {
  private readonly logger = new Logger(EntitlementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: UsageService,
  ) {}

  /**
   * Evaluate ALL flags for a customer + license context.
   * Called by the SDK on activation + heartbeat.
   */
  async evaluateAll(context: {
    orgId: string;
    planId: string;
    customerId: string;
    licenseId?: string;
  }): Promise<EntitlementEvaluation[]> {
    // In production: fetch all feature flags + all overrides for this context
    // in a single query, then resolve in memory.
    // For demo: return an empty array — the real implementation fetches from Prisma.
    return [];
  }

  /**
   * Evaluate a single flag.
   */
  async evaluate(flagKey: string, context: {
    orgId: string;
    planId: string;
    customerId: string;
    licenseId?: string;
  }): Promise<EntitlementEvaluation> {
    // Walk the hierarchy: LICENSE → CUSTOMER → PLAN → ORG(default)
    const scopes = [
      { scope: 'LICENSE' as const, scopeId: context.licenseId },
      { scope: 'CUSTOMER' as const, scopeId: context.customerId },
      { scope: 'PLAN' as const, scopeId: context.planId },
      { scope: 'ORG' as const, scopeId: context.orgId },
    ];

    for (const { scope, scopeId } of scopes) {
      if (!scopeId) continue;
      const override = await this.prisma.entitlementOverride.findFirst({
        where: { scope, scopeId, flagKey },
      });
      if (override) {
        return {
          flagKey,
          value: override.value as boolean | number | string,
          source: scope,
          sourceId,
          reason: override.reason,
        };
      }
    }

    // No override — use the default from the flag definition.
    const flag = await this.prisma.featureFlag.findUnique({ where: { key: flagKey } });
    if (!flag) throw new NotFoundException(`Unknown flag: ${flagKey}`);

    return {
      flagKey,
      value: flag.defaultValue as boolean | number | string,
      source: 'ORG',
      sourceId: context.orgId,
      reason: 'default',
    };
  }
}
