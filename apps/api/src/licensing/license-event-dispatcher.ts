import { Injectable, Logger, forwardRef, Inject } from '@nestjs/common';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AuditService } from '../audit/audit.service.js';

/**
 * License event dispatcher — wires the licensing service to:
 *   1. Outbound webhooks (per §8.8: "Configurable outbound webhooks for
 *      license.created/updated/revoked, machine.activated/deactivated")
 *   2. Realtime push (per §9.2: "wire up the optional WebSocket/SSE
 *      channel if you need an instant kill switch")
 *   3. Transactional email (per §8.8: "license issued, expiring in N
 *      days, expired, payment failed, new-machine-activation alert")
 *
 * The licensing service calls these methods after every state change.
 */

@Injectable()
export class LicenseEventDispatcher {
  private readonly logger = new Logger(LicenseEventDispatcher.name);

  constructor(
    @Inject(forwardRef(() => RealtimeGateway)) private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * License issued — fires webhook + sends email.
   */
  async onLicenseIssued(params: {
    licenseId: string;
    licenseKey: string;
    customerId: string;
    customerEmail: string;
    customerLocale: string;
    productName: string;
    organizationId: string;
  }): Promise<void> {
    // Outbound webhook
    void this.notifications.dispatch({
      event: 'license.created',
      organizationId: params.organizationId,
      customerId: params.customerId,
      payload: { licenseId: params.licenseId, licenseKey: params.licenseKey, productName: params.productName },
    });

    // Transactional email
    void this.notifications.dispatch({
      event: 'license.issued',
      organizationId: params.organizationId,
      customerId: params.customerId,
      customerEmail: params.customerEmail,
      customerLocale: params.customerLocale,
      payload: { licenseKey: params.licenseKey, productName: params.productName },
    });

    this.logger.log(`License issued event dispatched: ${params.licenseKey}`);
  }

  /**
   * License updated — fires webhook + realtime push.
   */
  async onLicenseUpdated(params: {
    licenseId: string;
    organizationId: string;
    customerId: string;
    changes: Record<string, unknown>;
  }): Promise<void> {
    void this.notifications.dispatch({
      event: 'license.updated',
      organizationId: params.organizationId,
      customerId: params.customerId,
      payload: { licenseId: params.licenseId, changes: params.changes },
    });

    // Realtime push — SDK can refresh its cached entitlements instantly
    this.realtime.pushEntitlementChange(params.licenseId, params.changes);

    this.logger.log(`License updated event dispatched: ${params.licenseId}`);
  }

  /**
   * License revoked — fires webhook + realtime push (instant kill switch).
   * Per §9.2: "an admin revoking a license in the dashboard takes effect
   * on the license's next heartbeat by default; wire up the optional
   * WebSocket/SSE channel if you need an instant kill switch."
   */
  async onLicenseRevoked(params: {
    licenseId: string;
    organizationId: string;
    customerId: string;
    reason: string;
  }): Promise<void> {
    void this.notifications.dispatch({
      event: 'license.revoked',
      organizationId: params.organizationId,
      customerId: params.customerId,
      payload: { licenseId: params.licenseId, reason: params.reason },
    });

    // Instant push — the SDK receives this and locks immediately
    this.realtime.pushRevocation(params.licenseId, params.reason);

    this.logger.log(`License revoked event dispatched: ${params.licenseId} (reason: ${params.reason})`);
  }

  /**
   * Machine activated — fires webhook + sends security alert email.
   * Per §8.8: "new-machine-activation security alert"
   */
  async onMachineActivated(params: {
    licenseId: string;
    machineId: string;
    machineName: string;
    customerId: string;
    customerEmail: string;
    customerLocale: string;
    country: string;
    fingerprint: string;
    organizationId: string;
  }): Promise<void> {
    void this.notifications.dispatch({
      event: 'machine.activated',
      organizationId: params.organizationId,
      customerId: params.customerId,
      payload: { machineId: params.machineId, machineName: params.machineName, licenseId: params.licenseId },
    });

    // Security alert email
    void this.notifications.dispatch({
      event: 'machine.new_activation_alert',
      organizationId: params.organizationId,
      customerId: params.customerId,
      customerEmail: params.customerEmail,
      customerLocale: params.customerLocale,
      payload: {
        machineName: params.machineName,
        country: params.country,
        fingerprint: params.fingerprint.slice(0, 32) + '...',
      },
    });

    this.logger.log(`Machine activated event dispatched: ${params.machineName}`);
  }

  /**
   * Machine deactivated — fires webhook.
   */
  async onMachineDeactivated(params: {
    licenseId: string;
    machineId: string;
    machineName: string;
    customerId: string;
    organizationId: string;
  }): Promise<void> {
    void this.notifications.dispatch({
      event: 'machine.deactivated',
      organizationId: params.organizationId,
      customerId: params.customerId,
      payload: { machineId: params.machineId, machineName: params.machineName },
    });

    this.logger.log(`Machine deactivated event dispatched: ${params.machineName}`);
  }
}
