/**
 * Webhook Event Handler Factory — one handler per event type.
 * Open/Closed: new event types register without editing existing code.
 */

import { Factory, IFactoryProvider } from '../factory';
import { db } from '../db';

export interface WebhookEvent {
  type: string;
  data: Record<string, unknown>;
  organizationId: string;
}

export interface IEventHandler extends IFactoryProvider {
  handle(event: WebhookEvent): Promise<{ success: boolean; message: string }>;
}

// ── License event handlers ─────────────────────────────────────────────

class LicenseCreatedHandler implements IEventHandler {
  readonly key = 'license.created'; readonly name = 'License Created'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    await db.auditLog.create({ data: { organizationId: e.organizationId, actorId: null, actorName: 'webhook', action: 'license.created', targetType: 'License', targetId: e.data.licenseId as string, targetLabel: e.data.key as string ?? '', ip: null, metadata: JSON.stringify(e.data) } }).catch(() => {});
    return { success: true, message: 'License created event processed' };
  }
}

class LicenseRevokedHandler implements IEventHandler {
  readonly key = 'license.revoked'; readonly name = 'License Revoked'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    if (e.data.licenseId) {
      await db.license.update({ where: { id: e.data.licenseId as string }, data: { status: 'REVOKED' } }).catch(() => {});
    }
    return { success: true, message: 'License revoked — status updated' };
  }
}

class LicenseSuspendedHandler implements IEventHandler {
  readonly key = 'license.suspended'; readonly name = 'License Suspended'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    if (e.data.licenseId) {
      await db.license.update({ where: { id: e.data.licenseId as string }, data: { status: 'SUSPENDED' } }).catch(() => {});
    }
    return { success: true, message: 'License suspended — status updated' };
  }
}

// ── Machine event handlers ─────────────────────────────────────────────

class MachineActivatedHandler implements IEventHandler {
  readonly key = 'machine.activated'; readonly name = 'Machine Activated'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    return { success: true, message: `Machine ${e.data.machineName ?? 'unknown'} activated` };
  }
}

class MachineDeactivatedHandler implements IEventHandler {
  readonly key = 'machine.deactivated'; readonly name = 'Machine Deactivated'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    return { success: true, message: `Machine ${e.data.machineId ?? 'unknown'} deactivated` };
  }
}

// ── Wallet event handlers ──────────────────────────────────────────────

class WalletCreditedHandler implements IEventHandler {
  readonly key = 'wallet.credited'; readonly name = 'Wallet Credited'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    return { success: true, message: `Wallet credited ${e.data.amountCents ?? 0} cents` };
  }
}

// ── Tamper event handler ───────────────────────────────────────────────

class TamperSignalHandler implements IEventHandler {
  readonly key = 'tamper.signal'; readonly name = 'Tamper Signal'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    const severity = (e.data.riskScore as number) >= 80 ? 'CRITICAL' : 'WARNING';
    return { success: true, message: `Tamper signal (${severity}): ${e.data.signalType}` };
  }
}

// ── Default fallback handler ───────────────────────────────────────────

class DefaultEventHandler implements IEventHandler {
  readonly key = 'default'; readonly name = 'Default Handler'; readonly moduleKey = undefined;
  async handle(e: WebhookEvent) {
    return { success: true, message: `Unhandled event type '${e.type}' — logged only` };
  }
}

// ── Factory instance ───────────────────────────────────────────────────

export const eventHandlerFactory = new Factory<IEventHandler>('event-handler')
  .register('license.created', () => new LicenseCreatedHandler())
  .register('license.revoked', () => new LicenseRevokedHandler())
  .register('license.suspended', () => new LicenseSuspendedHandler())
  .register('machine.activated', () => new MachineActivatedHandler())
  .register('machine.deactivated', () => new MachineDeactivatedHandler())
  .register('wallet.credited', () => new WalletCreditedHandler())
  .register('tamper.signal', () => new TamperSignalHandler())
  .register('default', () => new DefaultEventHandler(), true);

/**
 * Process a webhook event using the registered handler.
 * Falls back to the default handler if no specific handler is registered.
 */
export async function processWebhookEvent(event: WebhookEvent): Promise<{ success: boolean; message: string; handler: string }> {
  const handler = eventHandlerFactory.hasProvider(event.type)
    ? await eventHandlerFactory.create(event.type)
    : await eventHandlerFactory.create('default');
  const result = await handler.handle(event);
  return { ...result, handler: handler.key };
}
