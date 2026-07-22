import { Injectable, Logger } from '@nestjs/common';

/**
 * Email service — sends transactional emails via Resend (or Postmark).
 *
 * Per master spec §6: "Resend or Postmark + react-email for templates."
 * Per §8.8: "Every email sent in the recipient's locale."
 * Per §8.13: "React Email templates pulling from the same nestjs-i18n
 * message catalog as the API — one source of truth."
 *
 * In production: uses the Resend SDK + react-email rendered templates.
 * Here: logs the email + returns success.
 */

export interface TransactionalEmail {
  to: string;
  template: string;
  locale: string;
  data: Record<string, unknown>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async sendTransactional(email: TransactionalEmail): Promise<void> {
    this.logger.log(`Email queued: ${email.template} → ${email.to} (locale: ${email.locale})`);

    // In production:
    // const { Resend } = await import('resend');
    // const resend = new Resend(process.env.RESEND_API_KEY);
    // const html = await renderEmailTemplate(email.template, email.locale, email.data);
    // await resend.emails.send({
    //   from: process.env.EMAIL_FROM!,
    //   to: email.to,
    //   subject: getSubject(email.template, email.locale),
    //   html,
    // });
  }
}
