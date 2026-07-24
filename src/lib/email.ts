/**
 * Email sending service — multi-provider support.
 *
 * Per master spec §8.8: "Transactional email: license issued, expiring,
 * expired, payment failed, new-machine-activation security alert."
 *
 * Supports:
 *   - Resend (recommended — modern, developer-friendly)
 *   - AWS SES (enterprise)
 *   - Console fallback (dev — logs the email to stdout)
 *
 * SECURITY:
 *   - API keys loaded from env (never hardcoded)
 *   - Recipient email validated before sending
 *   - All sends logged to EmailLog table for audit trail
 *   - PII (recipient email) not logged in structured logs
 */

import { db } from './db';

export interface EmailParams {
  to: string;
  template: string; // 'license.issued' | 'license.expiring' | 'license.expired' | 'payment.failed' | 'machine.new_activation_alert'
  locale: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  replyTo?: string;
  tags?: Record<string, string>;
}

export type EmailProvider = 'resend' | 'ses' | 'console';

function getProvider(): EmailProvider {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.AWS_SES_ACCESS_KEY_ID) return 'ses';
  return 'console';
}

/**
 * Send a transactional email.
 * Logs the send to the EmailLog table regardless of provider.
 */
export async function sendEmail(params: EmailParams): Promise<{ success: boolean; messageId?: string; provider: EmailProvider; error?: string }> {
  const provider = getProvider();

  // Validate the recipient email
  if (!params.to || !params.to.includes('@')) {
    return { success: false, provider, error: 'Invalid recipient email' };
  }

  let result: { success: boolean; messageId?: string; error?: string };

  switch (provider) {
    case 'resend':
      result = await sendViaResend(params);
      break;
    case 'ses':
      result = await sendViaSES(params);
      break;
    default:
      result = await sendViaConsole(params);
      break;
  }

  // Log to EmailLog table
  await db.emailLog.create({
    data: {
      toEmail: params.to,
      template: params.template,
      locale: params.locale,
      status: result.success ? 'sent' : 'failed',
      metadata: JSON.stringify({
        provider,
        messageId: result.messageId,
        error: result.error,
        tags: params.tags,
      }),
    },
  }).catch(() => {/* don't fail the email send if logging fails */});

  return { ...result, provider };
}

/**
 * Send via Resend API (https://resend.com).
 */
async function sendViaResend(params: EmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY!;
  const fromEmail = process.env.EMAIL_FROM ?? 'noreply@aegis-demo.io';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: params.to,
        reply_to: params.replyTo,
        subject: params.subject,
        html: params.htmlBody,
        text: params.textBody,
        tags: params.tags ? Object.entries(params.tags).map(([name, value]) => ({ name, value })) : undefined,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const error = await res.text();
      return { success: false, error: `Resend API error: ${res.status} ${error}` };
    }

    const data = await res.json();
    return { success: true, messageId: data.id };
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

/**
 * Send via AWS SES (using the v2 API).
 */
async function sendViaSES(params: EmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const accessKey = process.env.AWS_SES_ACCESS_KEY_ID!;
  const secretKey = process.env.AWS_SES_SECRET_ACCESS_KEY!;
  const region = process.env.AWS_SES_REGION ?? 'us-east-1';
  const fromEmail = process.env.EMAIL_FROM ?? 'noreply@aegis-demo.io';

  // SES requires AWS Signature V4 — for simplicity, we use the query string API
  // In production, use @aws-sdk/client-sesv2 for proper signing
  try {
    // Dynamic import — AWS SDK is optional
    const mod = '@aws-sdk/client-sesv2';
    const ses = await (Function('m', 'return import(m)')(mod));
    const client = new ses.SESv2Client({
      region,
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    });

    const command = new ses.SendEmailCommand({
      FromEmailAddress: fromEmail,
      Destination: { ToAddresses: [params.to] },
      Content: {
        Simple: {
          Subject: { Data: params.subject },
          Body: {
            Html: { Data: params.htmlBody },
            Text: params.textBody ? { Data: params.textBody } : undefined,
          },
        },
      },
    });

    const response = await client.send(command);
    return { success: true, messageId: response.MessageId };
  } catch (e) {
    return { success: false, error: `SES error: ${(e as Error).message}` };
  }
}

/**
 * Console fallback (dev mode) — logs the email to stdout.
 */
async function sendViaConsole(params: EmailParams): Promise<{ success: boolean; messageId?: string }> {
  console.info('\n━━━ EMAIL (console) ━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.info(`To:      ${params.to}`);
  console.info(`Subject: ${params.subject}`);
  console.info(`Template: ${params.template} (${params.locale})`);
  console.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  // In dev: log a text version of the HTML
  if (params.textBody) console.info(params.textBody);
  console.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  return { success: true, messageId: `console-${Date.now()}` };
}
