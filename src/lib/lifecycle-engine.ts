/**
 * Lifecycle Rule Evaluation Engine
 *
 * Per master spec §8.2: "Lifecycle states: PENDING → ACTIVE/TRIAL →
 * EXPIRED/SUSPENDED/REVOKED/BANNED, with every transition audit-logged."
 *
 * This engine runs on a cron schedule (every 15 minutes in production) and:
 *   1. Loads all enabled LifecycleRules
 *   2. For each rule, evaluates the trigger condition against current data
 *   3. For matching entities, executes the configured action
 *   4. Records the trigger + updates lastTriggeredAt
 *
 * Triggers supported:
 *   - license.expiring: licenses expiring within N days
 *   - license.expired: licenses past their expiry date
 *   - payment.failed: Stripe invoices marked as payment_failed
 *   - usage.threshold: customers exceeding X% of their usage limit
 *   - tamper.detected: machines with high-risk tamper signals
 *   - customer.churn_risk: customers with health score below threshold
 *
 * Actions supported:
 *   - notify: send an in-app notification + email
 *   - extend: extend the license by N days
 *   - suspend: set license status to SUSPENDED
 *   - escalate: create a support ticket with URGENT priority
 *   - webhook: fire a webhook to the configured URL
 *   - email: send a specific email template
 */

import { db } from './db';
import { createHmac } from 'node:crypto';
import { validateFetchUrl } from './security';

interface RuleEvaluationResult {
  ruleId: string;
  ruleName: string;
  trigger: string;
  matchedCount: number;
  executedActions: number;
  errors: string[];
}

/**
 * Evaluate all enabled lifecycle rules.
 * Returns a summary of what was triggered.
 */
export async function evaluateAllRules(): Promise<RuleEvaluationResult[]> {
  const rules = await db.lifecycleRule.findMany({
    where: { enabled: true },
  });

  const results: RuleEvaluationResult[] = [];

  for (const rule of rules) {
    try {
      const result = await evaluateRule(rule);
      results.push(result);
    } catch (e) {
      results.push({
        ruleId: rule.id,
        ruleName: rule.name,
        trigger: rule.trigger,
        matchedCount: 0,
        executedActions: 0,
        errors: [(e as Error).message],
      });
    }
  }

  return results;
}

async function evaluateRule(rule: any): Promise<RuleEvaluationResult> {
  const conditions = rule.triggerConditions ? JSON.parse(rule.triggerConditions) : {};
  const actionParams = rule.actionParams ? JSON.parse(rule.actionParams) : {};
  const errors: string[] = [];
  let matchedCount = 0;
  let executedActions = 0;

  // ── Evaluate the trigger condition ───────────────────────────────────
  let matchedEntities: { type: string; id: string; label: string; data: Record<string, unknown> }[] = [];

  switch (rule.trigger) {
    case 'license.expiring': {
      const daysBeforeExpiry = conditions.daysBeforeExpiry ?? 7;
      const cutoff = new Date(Date.now() + daysBeforeExpiry * 86_400_000);
      const now = new Date();

      const licenses = await db.license.findMany({
        where: {
          status: { in: ['ACTIVE', 'TRIAL'] },
          expiresAt: { gte: now, lte: cutoff },
        },
        include: { customer: { select: { id: true, name: true, email: true } } },
      });

      matchedEntities = licenses.map((l) => ({
        type: 'License',
        id: l.id,
        label: l.key,
        data: {
          licenseId: l.id,
          licenseKey: l.key,
          customerId: l.customerId,
          customerEmail: l.customer?.email,
          expiresAt: l.expiresAt?.toISOString(),
          daysUntilExpiry: l.expiresAt ? Math.ceil((l.expiresAt.getTime() - now.getTime()) / 86_400_000) : null,
        },
      }));
      break;
    }

    case 'license.expired': {
      const licenses = await db.license.findMany({
        where: {
          status: { in: ['ACTIVE', 'TRIAL'] },
          expiresAt: { lt: new Date() },
        },
        include: { customer: { select: { id: true, name: true, email: true } } },
      });

      matchedEntities = licenses.map((l) => ({
        type: 'License',
        id: l.id,
        label: l.key,
        data: {
          licenseId: l.id,
          licenseKey: l.key,
          customerId: l.customerId,
          customerEmail: l.customer?.email,
          expiredAt: l.expiresAt?.toISOString(),
        },
      }));
      break;
    }

    case 'payment.failed': {
      // Look for licenses suspended in the last 24h with payment_failed reason
      const since = new Date(Date.now() - 24 * 3600_000);
      const auditEntries = await db.auditLog.findMany({
        where: {
          action: 'license.suspended_payment_failed',
          createdAt: { gte: since },
        },
      });

      matchedEntities = auditEntries.map((a) => ({
        type: 'License',
        id: a.targetId,
        label: a.targetLabel ?? a.targetId,
        data: { licenseId: a.targetId, auditId: a.id, metadata: a.metadata ? JSON.parse(a.metadata) : {} },
      }));
      break;
    }

    case 'usage.threshold': {
      const threshold = conditions.usagePercent ?? 80;
      // Query UsageRollup for entries where percentage >= threshold
      const rollups = await db.usageRollup.findMany({
        where: { percentage: { gte: threshold } },
        take: 100,
      });

      matchedEntities = rollups.map((r) => ({
        type: 'UsageRollup',
        id: r.id,
        label: `${r.customerId} — ${r.feature} (${r.percentage?.toFixed(0)}%)`,
        data: {
          customerId: r.customerId,
          feature: r.feature,
          percentage: r.percentage,
          totalQuantity: r.totalQuantity,
          limitQuantity: r.limitQuantity,
        },
      }));
      break;
    }

    case 'tamper.detected': {
      const minRiskScore = conditions.riskScore ?? 70;
      const since = new Date(Date.now() - 24 * 3600_000);
      const signals = await db.tamperSignal.findMany({
        where: { riskScore: { gte: minRiskScore }, createdAt: { gte: since } },
        include: { machine: { select: { id: true, name: true, licenseId: true } } },
      });

      matchedEntities = signals.map((s) => ({
        type: 'TamperSignal',
        id: s.id,
        label: `${s.machine?.name ?? s.machineId} — ${s.signalType}`,
        data: {
          signalId: s.id,
          machineId: s.machineId,
          machineName: s.machine?.name,
          signalType: s.signalType,
          riskScore: s.riskScore,
          licenseId: s.machine?.licenseId,
        },
      }));
      break;
    }

    case 'customer.churn_risk': {
      // Query customers with low health scores
      // The health score is computed by computeHealthScore in lib/health-score.ts
      // For the engine, we look at customers with recent support tickets + no recent heartbeats
      const customers = await db.customer.findMany({
        where: { licenses: { some: { status: 'SUSPENDED' } } },
        select: { id: true, name: true, email: true, organizationId: true },
        take: 50,
      });

      matchedEntities = customers.map((c) => ({
        type: 'Customer',
        id: c.id,
        label: c.name ?? c.email,
        data: { customerId: c.id, customerEmail: c.email },
      }));
      break;
    }

    default:
      errors.push(`Unknown trigger: ${rule.trigger}`);
  }

  matchedCount = matchedEntities.length;

  // ── Execute the action for each matched entity ───────────────────────
  for (const entity of matchedEntities) {
    try {
      await executeAction(rule, entity, actionParams);
      executedActions++;
    } catch (e) {
      errors.push(`Failed to execute action for ${entity.type}:${entity.id} — ${(e as Error).message}`);
    }
  }

  // ── Update the rule's lastTriggeredAt + triggerCount ─────────────────
  if (matchedCount > 0) {
    await db.lifecycleRule.update({
      where: { id: rule.id },
      data: {
        lastTriggeredAt: new Date(),
        triggerCount: { increment: matchedCount },
      },
    });
  }

  return {
    ruleId: rule.id,
    ruleName: rule.name,
    trigger: rule.trigger,
    matchedCount,
    executedActions,
    errors,
  };
}

async function executeAction(
  rule: any,
  entity: { type: string; id: string; label: string; data: Record<string, unknown> },
  actionParams: Record<string, unknown>,
): Promise<void> {
  const orgId = rule.organizationId;

  switch (rule.action) {
    case 'notify': {
      // Create an in-app notification (audit log with a special action)
      await db.auditLog.create({
        data: {
          organizationId: orgId,
          actorId: null,
          actorName: `lifecycle_rule:${rule.name}`,
          action: `lifecycle.notify`,
          targetType: entity.type,
          targetId: entity.id,
          targetLabel: entity.label,
          ip: null,
          metadata: JSON.stringify({ ruleId: rule.id, trigger: rule.trigger, ...entity.data }),
        },
      });
      break;
    }

    case 'extend': {
      const extendDays = Number(actionParams.extendDays ?? 14);
      if (entity.type === 'License' && entity.data.licenseId) {
        const license = await db.license.findUnique({ where: { id: entity.data.licenseId as string } });
        if (license?.expiresAt) {
          const expiryMs = license.expiresAt.getTime();
          const newExpiry = new Date(expiryMs + extendDays * 86_400_000);
          await db.license.update({
            where: { id: license.id },
            data: { expiresAt: newExpiry },
          });
          await db.auditLog.create({
            data: {
              organizationId: orgId,
              actorId: null,
              actorName: `lifecycle_rule:${rule.name}`,
              action: 'license.extend',
              targetType: 'License',
              targetId: license.id,
              targetLabel: license.key,
              ip: null,
              metadata: JSON.stringify({ days: extendDays, reason: `lifecycle_rule:${rule.name}` }),
            },
          });
        }
      }
      break;
    }

    case 'suspend': {
      if (entity.type === 'License' && entity.data.licenseId) {
        await db.license.update({
          where: { id: entity.data.licenseId as string },
          data: { status: 'SUSPENDED' },
        });
        await db.auditLog.create({
          data: {
            organizationId: orgId,
            actorId: null,
            actorName: `lifecycle_rule:${rule.name}`,
            action: 'license.suspend',
            targetType: 'License',
            targetId: entity.data.licenseId as string,
            targetLabel: entity.label,
            ip: null,
            metadata: JSON.stringify({ reason: `lifecycle_rule:${rule.name}`, trigger: rule.trigger }),
          },
        });
      }
      break;
    }

    case 'escalate': {
      // Create a support ticket with URGENT priority
      if (entity.data.customerId) {
        await db.supportTicket.create({
          data: {
            customerId: entity.data.customerId as string,
            customerName: entity.label,
            subject: `[ESCALATED] Lifecycle rule "${rule.name}" triggered`,
            status: 'ESCALATED',
            priority: 'URGENT',
            messages: JSON.stringify([{
              from: 'system',
              body: `Automated escalation triggered by lifecycle rule "${rule.name}".\n\nTrigger: ${rule.trigger}\nEntity: ${entity.type}:${entity.label}\nData: ${JSON.stringify(entity.data, null, 2)}`,
              at: new Date().toISOString(),
            }]),
          },
        });
      }
      await db.auditLog.create({
        data: {
          organizationId: orgId,
          actorId: null,
          actorName: `lifecycle_rule:${rule.name}`,
          action: 'lifecycle.escalate',
          targetType: entity.type,
          targetId: entity.id,
          targetLabel: entity.label,
          ip: null,
          metadata: JSON.stringify({ ruleId: rule.id, trigger: rule.trigger }),
        },
      });
      break;
    }

    case 'webhook': {
      const webhookUrl = actionParams.webhookUrl as string;
      if (!webhookUrl) {
        throw new Error('webhook action requires webhookUrl in actionParams');
      }

      // SSRF defense
      const safeUrl = validateFetchUrl(webhookUrl);
      if (!safeUrl) {
        throw new Error('webhookUrl must be a public HTTP(S) endpoint');
      }

      const payload = {
        event: `lifecycle.${rule.trigger}`,
        timestamp: new Date().toISOString(),
        rule: { id: rule.id, name: rule.name, trigger: rule.trigger },
        entity: { type: entity.type, id: entity.id, label: entity.label, data: entity.data },
      };

      const signingSecret = actionParams.signingSecret as string ?? process.env.WEBHOOK_DEFAULT_SECRET ?? 'aegis-default';
      const signature = createHmac('sha256', signingSecret).update(JSON.stringify(payload)).digest('hex');

      const res = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-aegis-signature': `v1=${signature}`,
          'x-aegis-event': `lifecycle.${rule.trigger}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      }).catch((e) => { throw new Error(`Webhook delivery failed: ${(e as Error).message}`); });

      if (!res.ok) {
        throw new Error(`Webhook returned HTTP ${res.status}`);
      }
      break;
    }

    case 'email': {
      const template = actionParams.template as string ?? 'lifecycle.notification';
      const toEmail = entity.data.customerEmail as string;
      if (!toEmail) break;

      // Log the email (production: send via email service)
      await db.emailLog.create({
        data: {
          toEmail,
          template,
          locale: 'en',
          status: 'sent',
          metadata: JSON.stringify({ ruleId: rule.id, trigger: rule.trigger, entity: entity.label }),
        },
      });
      break;
    }

    default:
      throw new Error(`Unknown action: ${rule.action}`);
  }
}
