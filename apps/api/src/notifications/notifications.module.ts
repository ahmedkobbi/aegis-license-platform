import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import { EmailService } from './email.service';

@Module({
  providers: [NotificationsService, WebhookDispatcherService, EmailService],
  exports: [NotificationsService, EmailService, WebhookDispatcherService],
})
export class NotificationsModule {}
