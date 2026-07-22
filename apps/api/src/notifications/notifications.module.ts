import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { WebhookDispatcherService } from './webhook-dispatcher.service.js';
import { EmailService } from './email.service.js';

@Module({
  providers: [NotificationsService, WebhookDispatcherService, EmailService],
  exports: [NotificationsService, EmailService],
})
export class NotificationsModule {}
