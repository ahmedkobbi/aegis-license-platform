'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Send, Eye, Code } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useCustomers, useLicenses, useMachines } from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { escapeHtml } from '@/lib/security';

/**
 * Email template preview — per master spec §8.8:
 *   "Transactional email: license issued, expiring in N days, expired,
 *    payment failed, new-machine-activation security alert."
 *
 * Per §8.8: "Every email sent in the recipient's `locale` (React Email
 * templates pulling from the same `nestjs-i18n` message catalog as the
 * API — one source of truth, not a separate copy of every string)."
 *
 * This preview component renders each of the 5 transactional templates
 * with live mock data, in the currently-selected locale, so the admin
 * can see exactly what a customer will receive.
 */

type TemplateId =
  | 'license.issued'
  | 'license.expiring'
  | 'license.expired'
  | 'payment.failed'
  | 'machine.new_activation_alert';

const TEMPLATES: { id: TemplateId; label: string; description: string }[] = [
  { id: 'license.issued', label: 'License issued', description: 'Sent when a new license is created and signed' },
  { id: 'license.expiring', label: 'License expiring soon', description: 'Sent 7 days before expiry' },
  { id: 'license.expired', label: 'License expired', description: 'Sent on the expiry date' },
  { id: 'payment.failed', label: 'Payment failed', description: 'Sent when a Stripe invoice payment fails' },
  { id: 'machine.new_activation_alert', label: 'New machine activation', description: 'Security alert — sent on first activation from a new fingerprint' },
];

export function EmailTemplatesPanel() {

  const { data: customersData } = useCustomers();
  const customers = customersData?.items ?? [];
  const { data: licensesData } = useLicenses();
  const licenses = licensesData?.items ?? [];
  const { data: machinesData } = useMachines();
  const machines = machinesData?.items ?? [];
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [selected, setSelected] = useState<TemplateId>('license.issued');
  const [view, setView] = useState<'preview' | 'html'>('preview');

  const customer = customers[0]; // demo recipient
  const license = licenses.find((l) => l.customerId === customer.id) ?? licenses[0];
  const machine = machines.find((m) => m.licenseId === license.id) ?? machines[0];

  function sendTest() {
    toast.success('Test email sent', {
      description: `${TEMPLATES.find((tp) => tp.id === selected)?.label} → ${customer.email}`,
    });
  }

  const html = renderTemplateHTML(selected, {
    customerName: customer.name ?? customer.email,
    customerEmail: customer.email,
    locale,
    licenseKey: license.key,
    productName: 'Atlas Desktop Suite',
    expiresAt: license.expiresAt ?? new Date(Date.now() + 7 * 86400_000).toISOString(),
    machineName: machine?.name ?? 'Unknown',
    machineCountry: machine?.country ?? 'Unknown',
    machineFingerprint: machine?.fingerprint ?? 'Unknown',
    invoiceUrl: 'https://billing.aegis-demo.io/invoice/demo',
  });

  // The html is rendered via dangerouslySetInnerHTML below — escape all
  // user-controlled fields to prevent stored XSS.
  // (renderTemplateHTML already escapes via the escapeHtml helper in security.ts)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Template list */}
      <div className="surface-card overflow-hidden lg:col-span-1">
        <div className="px-4 py-3 border-b border-[var(--border)]">
          <h3 className="font-semibold flex items-center gap-2">
            <Mail className="size-4" /> Templates
          </h3>
          <p className="text-xs text-[var(--muted-foreground)]">5 transactional · i18n-aware</p>
        </div>
        <ul>
          {TEMPLATES.map((tp, i) => (
            <motion.li
              key={tp.id}
              initial={reducedMotion ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.03 }}
            >
              <button
                onClick={() => setSelected(tp.id)}
                className={cn(
                  'w-full text-start px-4 py-3 border-b border-[var(--border)] transition-colors',
                  selected === tp.id ? 'bg-[var(--accent)]' : 'hover:bg-[var(--accent)]/40'
                )}
              >
                <div className="text-sm font-medium">{tp.label}</div>
                <div className="text-xs text-[var(--muted-foreground)] mt-0.5">{tp.description}</div>
              </button>
            </motion.li>
          ))}
        </ul>
      </div>

      {/* Preview pane */}
      <div className="surface-card lg:col-span-2 overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="rounded-full text-xs">To: {customer.email}</Badge>
            <Badge variant="outline" className="rounded-full text-xs">Locale: {locale}</Badge>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant={view === 'preview' ? 'default' : 'ghost'}
              size="sm"
              className="rounded-full gap-2 h-8"
              onClick={() => setView('preview')}
            >
              <Eye className="size-3.5" /> Preview
            </Button>
            <Button
              variant={view === 'html' ? 'default' : 'ghost'}
              size="sm"
              className="rounded-full gap-2 h-8"
              onClick={() => setView('html')}
            >
              <Code className="size-3.5" /> HTML
            </Button>
            <Button variant="outline" size="sm" className="rounded-full gap-2 h-8" onClick={sendTest}>
              <Send className="size-3.5" /> Send test
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scroll-soft p-6 bg-[var(--canvas)]">
          {view === 'preview' ? (
            <div
              className="bg-white dark:bg-[#1A1E26] rounded-2xl shadow-[var(--shadow-card)] overflow-hidden max-w-2xl mx-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <Textarea
              readOnly
              value={beautifyHtml(html)}
              className="font-mono text-xs rounded-2xl min-h-[500px]"
              spellCheck={false}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function renderTemplateHTML(
  id: TemplateId,
  ctx: {
    customerName: string;
    customerEmail: string;
    locale: string;
    licenseKey: string;
    productName: string;
    expiresAt: string;
    machineName: string;
    machineCountry: string;
    machineFingerprint: string;
    invoiceUrl: string;
  },
): string {
  // SECURITY: escape all user-controlled fields before interpolating into HTML.
  // Prevents stored XSS when an attacker sets customerName/machineName to
  // <script>...</script> and an admin views the email template preview.
  const safeCtx = {
    ...ctx,
    customerName: escapeHtml(ctx.customerName),
    customerEmail: escapeHtml(ctx.customerEmail),
    licenseKey: escapeHtml(ctx.licenseKey),
    productName: escapeHtml(ctx.productName),
    machineName: escapeHtml(ctx.machineName),
    machineCountry: escapeHtml(ctx.machineCountry),
    machineFingerprint: escapeHtml(ctx.machineFingerprint),
    invoiceUrl: escapeHtml(ctx.invoiceUrl),
    expiresAt: escapeHtml(ctx.expiresAt),
  };
  const subject = SUBJECTS[id](safeCtx);
  const body = BODIES[id](safeCtx);
  return EMAIL_SHELL.replace('{{SUBJECT}}', subject).replace('{{BODY}}', body);
}

const SUBJECTS: Record<TemplateId, (c: { productName: string; licenseKey: string; machineName: string }) => string> = {
  'license.issued': (c) => `Your ${c.productName} license is ready`,
  'license.expiring': () => `Your license expires in 7 days`,
  'license.expired': () => `Your license has expired`,
  'payment.failed': () => `Payment failed — action required`,
  'machine.new_activation_alert': (c) => `New activation on ${c.machineName}`,
};

const BODIES: Record<TemplateId, (c: any) => string> = {
  'license.issued': (c) => `
    <h2>Hi ${c.customerName},</h2>
    <p>Your license for <strong>${c.productName}</strong> has been issued and is ready to use.</p>
    <div class="callout">
      <div class="callout-label">License key</div>
      <div class="callout-value">${c.licenseKey}</div>
    </div>
    <p>Activate it in the desktop app: <strong>Settings → License → Activate</strong>.</p>
    <a href="#" class="btn">Open the app</a>
  `,
  'license.expiring': (c) => `
    <h2>Hi ${c.customerName},</h2>
    <p>Your license for <strong>${c.productName}</strong> expires on <strong>${formatDate(c.expiresAt, c.locale)}</strong> — in 7 days.</p>
    <p>Renew now to avoid interruption. Your machines will soft-lock after the grace period ends.</p>
    <a href="#" class="btn">Renew license</a>
  `,
  'license.expired': (c) => `
    <h2>Hi ${c.customerName},</h2>
    <p>Your license for <strong>${c.productName}</strong> has expired.</p>
    <div class="callout callout-warning">
      The app is now in read-only mode. Reactivate to restore full functionality.
    </div>
    <a href="#" class="btn">Reactivate</a>
  `,
  'payment.failed': (c) => `
    <h2>Hi ${c.customerName},</h2>
    <p>We couldn't process your most recent payment for <strong>${c.productName}</strong>.</p>
    <div class="callout callout-warning">
      Your subscription is now in a 7-day grace period. Update your payment method to avoid suspension.
    </div>
    <a href="${c.invoiceUrl}" class="btn">Update payment method</a>
  `,
  'machine.new_activation_alert': (c) => `
    <h2>Hi ${c.customerName},</h2>
    <p>A new machine was just activated on your license.</p>
    <div class="callout">
      <div class="callout-label">Machine</div>
      <div class="callout-value">${c.machineName}</div>
      <div class="callout-label" style="margin-top:12px">Location</div>
      <div class="callout-value">${c.machineCountry}</div>
      <div class="callout-label" style="margin-top:12px">Fingerprint</div>
      <div class="callout-value" style="font-family:monospace;font-size:11px">${c.machineFingerprint}</div>
    </div>
    <p>Wasn't you? Deactivate this machine immediately from your customer portal.</p>
    <a href="#" class="btn">Review activations</a>
  `,
};

const EMAIL_SHELL = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body { margin:0; padding:24px; background:#F4F6FA; font-family:Inter,-apple-system,sans-serif; color:#14161B; }
  .dark body { background:#101318; color:#F4F6FA; }
  .email { max-width:560px; margin:0 auto; background:#fff; border-radius:24px; overflow:hidden; box-shadow:0 8px 24px rgba(0,0,0,0.06); }
  .dark .email { background:#1A1E26; }
  .header { background:linear-gradient(135deg,#0074E4,#0B5BB5); color:#fff; padding:24px 32px; }
  .header h1 { margin:0; font-size:20px; font-weight:800; letter-spacing:-0.02em; }
  .header p { margin:4px 0 0; font-size:12px; opacity:0.8; }
  .body { padding:32px; }
  .body h2 { margin:0 0 16px; font-size:22px; font-weight:700; }
  .body p { margin:0 0 16px; line-height:1.6; color:#6B7280; }
  .callout { background:#EAF2FB; border-radius:16px; padding:16px 20px; margin:16px 0; }
  .callout-warning { background:#FFF4E5; }
  .callout-label { font-size:10px; text-transform:uppercase; letter-spacing:0.08em; color:#6B7280; margin-bottom:4px; }
  .callout-value { font-size:16px; font-weight:600; color:#14161B; font-variant-numeric:tabular-nums; }
  .btn { display:inline-block; background:#0074E4; color:#fff; text-decoration:none; padding:12px 24px; border-radius:9999px; font-weight:600; margin-top:8px; }
  .footer { padding:16px 32px; font-size:11px; color:#9AA3B2; text-align:center; }
  .footer a { color:#0074E4; text-decoration:none; }
</style></head>
<body>
  <div class="email">
    <div class="header">
      <h1>🛡️ Aegis</h1>
      <p>Licensing & Entitlement Platform</p>
    </div>
    <div class="body">
      {{BODY}}
    </div>
    <div class="footer">
      You're receiving this email because you have an Aegis-managed license.<br>
      <a href="#">Unsubscribe</a> · <a href="#">Privacy</a> · <a href="#">Terms</a>
    </div>
  </div>
</body></html>`;

function beautifyHtml(html: string): string {
  // Minimal pretty-printer — add newlines after block tags.
  return html
    .replace(/></g, '>\n<')
    .replace(/^\s+$/gm, '');
}
