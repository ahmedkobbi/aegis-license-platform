/**
 * Email Provider Factory — multi-provider email sending.
 * Open/Closed: new providers register without editing existing code.
 */

import { Factory, IFactoryProvider } from '../factory';
import { db } from '../db';

export interface EmailParams {
  to: string; template: string; locale: string; subject: string;
  htmlBody: string; textBody?: string; replyTo?: string; tags?: Record<string, string>;
}

export interface IEmailProvider extends IFactoryProvider {
  send(params: EmailParams): Promise<{ success: boolean; messageId?: string; error?: string }>;
}

class ResendProvider implements IEmailProvider {
  readonly key = 'resend'; readonly name = 'Resend'; readonly moduleKey = 'email';
  async send(p: EmailParams) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return { success: false, error: 'RESEND_API_KEY not configured' };
    const from = process.env.EMAIL_FROM ?? 'noreply@aegis-demo.io';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: p.to, reply_to: p.replyTo, subject: p.subject, html: p.htmlBody, text: p.textBody }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return { success: false, error: `Resend ${res.status}` };
      const d = await res.json(); return { success: true, messageId: d.id };
    } catch (e) { return { success: false, error: (e as Error).message }; }
  }
}

class SESProvider implements IEmailProvider {
  readonly key = 'ses'; readonly name = 'AWS SES'; readonly moduleKey = 'email';
  async send(p: EmailParams) {
    const ak = process.env.AWS_SES_ACCESS_KEY_ID; const sk = process.env.AWS_SES_SECRET_ACCESS_KEY;
    if (!ak || !sk) return { success: false, error: 'SES credentials not configured' };
    try {
      const mod = '@aws-sdk/client-sesv2'; const ses = await (Function('m', 'return import(m)')(mod));
      const client = new ses.SESv2Client({ region: process.env.AWS_SES_REGION ?? 'us-east-1', credentials: { accessKeyId: ak, secretAccessKey: sk } });
      const cmd = new ses.SendEmailCommand({ FromEmailAddress: process.env.EMAIL_FROM ?? 'noreply@aegis-demo.io', Destination: { ToAddresses: [p.to] }, Content: { Simple: { Subject: { Data: p.subject }, Body: { Html: { Data: p.htmlBody } } } } });
      const r = await client.send(cmd); return { success: true, messageId: r.MessageId };
    } catch (e) { return { success: false, error: `SES: ${(e as Error).message}` }; }
  }
}

class ConsoleEmailProvider implements IEmailProvider {
  readonly key = 'console'; readonly name = 'Console (dev)'; readonly moduleKey = undefined;
  async send(p: EmailParams) {
    console.info(`\n━━━ EMAIL ━━━\nTo: ${p.to}\nSubject: ${p.subject}\n━━━━━━━━━━━\n`);
    return { success: true, messageId: `console-${Date.now()}` };
  }
}

export const emailFactory = new Factory<IEmailProvider>('email')
  .register('resend', () => new ResendProvider())
  .register('ses', () => new SESProvider())
  .register('console', () => new ConsoleEmailProvider(), true);

export async function sendEmail(params: EmailParams): Promise<{ success: boolean; provider: string; messageId?: string; error?: string }> {
  const provider = await emailFactory.createBestAvailable(['resend', 'ses', 'console']);
  const result = await provider.send(params);
  await db.emailLog.create({ data: { toEmail: params.to, template: params.template, locale: params.locale, status: result.success ? 'sent' : 'failed', metadata: JSON.stringify({ provider: provider.key, messageId: result.messageId, error: result.error }) } }).catch(() => {});
  return { ...result, provider: provider.key };
}
