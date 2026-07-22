import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EmailService } from '../notifications/email.service.js';

/**
 * Email dispatch processor — per master spec §6:
 *   "BullMQ (@nestjs/bullmq) — ... email dispatch"
 *
 * Transactional emails are enqueued here (fire-and-forget from the
 * request handler). The processor calls the EmailService which uses
 * Resend/Postmark to actually send.
 *
 * Per §8.8: "Every email sent in the recipient's locale."
 */

@Processor('email-dispatch', { concurrency: 5 })
export class EmailDispatchProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailDispatchProcessor.name);

  constructor(private readonly email: EmailService) {
    super();
  }

  async process(job: Job<{
    to: string;
    template: string;
    locale: string;
    data: Record<string, unknown>;
  }>): Promise<void> {
    const { to, template, locale, data } = job.data;

    this.logger.log(`Email dispatch: ${template} → ${to} (locale: ${locale})`);

    await this.email.sendTransactional({
      to,
      template,
      locale,
      data,
    });
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Email sent: ${job.data.template} → ${job.data.to}`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Email failed: ${job.data.template} → ${job.data.to}: ${err.message}`);
  }
}
