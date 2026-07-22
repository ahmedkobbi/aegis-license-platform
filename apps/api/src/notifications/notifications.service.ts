import { Injectable, Logger } from '@nestjs/common';
import { EmailService } from './email.service.js';
import { WebhookDispatcherService } from './webhook-dispatcher.service.js';

/**
 * Notifications service — central dispatch for transactional emails +
 * outbound webhooks.
 *
 * Per master spec §8.8:
 *   "Transactional email: license issued, expiring in N days, expired,
 *    payment failed, new-machine-activation security alert."
 *   "Configurable outbound webhooks for license.created/updated/revoked,
 *    machine.activated/deactivated."
 *   "Every email sent in the recipient's locale."
 */

export type NotificationEvent =
  | 'license.issued'
  | 'license.expiring'
  | 'license.expired'
  | 'payment.failed'
  | 'machine.new_activation_alert'
  | 'license.created'
  | 'license.updated'
  | 'license.revoked'
  | 'machine.activated'
  | 'machine.deactivated';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly email: EmailService,
    private readonly webhooks: WebhookDispatcherService,
  ) {}

  /**
   * Dispatch a notification — sends email (if applicable) + fires outbound
   * webhooks. Fire-and-forget — never blocks the caller.
   */
  async dispatch(params: {
    event: NotificationEvent;
    customerId?: string;
    customerEmail?: string;
    customerLocale?: string;
    payload: Record<string, unknown>;
    organizationId: string;
  }): Promise<void> {
    // Email for transactional events.
    const EMAIL_EVENTS: NotificationEvent[] = [
      'license.issued',
      'license.expiring',
      'license.expired',
      'payment.failed',
      'machine.new_activation_alert',
    ];

    if (EMAIL_EVENTS.includes(params.event) && params.customerEmail) {
      void this.email.sendTransactional({
        to: params.customerEmail,
        template: params.event,
        locale: params.customerLocale ?? 'en',
        data: params.payload,
      });
    }

    // Outbound webhooks for all events.
    void this.webhooks.dispatch({
      event: params.event,
      organizationId: params.organizationId,
      payload: params.payload,
    });
  }
}
