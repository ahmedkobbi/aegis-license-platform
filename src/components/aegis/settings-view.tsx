'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  FileText,
  KeyRound,
  Webhook,
  ShieldCheck,
  ShieldAlert,
  Mail,
  Globe,
  Palette,
  Flag,
  Plus,
  RotateCw,
  Ban,
  Fingerprint,
  Copy,
  Check,
  Loader2,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useLocale as useLocaleHook } from './locale-provider';
import { useApiKeys, usePolicies, useProducts, useWebhooks, CURRENT_ORG } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LOCALES, LOCALE_LABELS, LOCALE_FLAGS } from '@/lib/i18n';
import { formatDate } from '@/lib/format';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { EmailTemplatesPanel } from './email-templates';
import { WebhookDeliveryLog } from './webhook-delivery-log';
import { AnomalyDetectionPanel } from './anomaly-detection';
import { IpAllowListPanel } from './ip-allow-list';
import { WhiteLabelPanel } from './white-label';
import { FeatureFlagsManager } from './feature-flags-manager';
import { TotpEnrollmentDialog } from './totp-enrollment-dialog';

type TabKey = 'organization' | 'policies' | 'featureFlags' | 'apiKeys' | 'webhooks' | 'webhookDelivery' | 'emailTemplates' | 'security' | 'anomalies' | 'ipAllowList' | 'whiteLabel' | 'i18n';

export function SettingsView() {
  const { t } = useLocale();
  const { data: webhooksData } = useWebhooks();
  const webhookEndpoints = webhooksData ?? [];
  const [tab, setTab] = useState<TabKey>('organization');

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="space-y-4">
      <TabsList className="bg-[var(--surface)] p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
        <TabsTrigger value="organization" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Building2 className="size-4" /> <span className="hidden sm:inline">{t('settings.tab.organization')}</span>
        </TabsTrigger>
        <TabsTrigger value="policies" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <FileText className="size-4" /> <span className="hidden sm:inline">{t('settings.tab.policies')}</span>
        </TabsTrigger>
        <TabsTrigger value="featureFlags" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Flag className="size-4" /> <span className="hidden lg:inline">Feature flags</span>
        </TabsTrigger>
        <TabsTrigger value="apiKeys" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <KeyRound className="size-4" /> <span className="hidden sm:inline">{t('settings.tab.apiKeys')}</span>
        </TabsTrigger>
        <TabsTrigger value="webhooks" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Webhook className="size-4" /> <span className="hidden sm:inline">{t('settings.tab.webhooks')}</span>
        </TabsTrigger>
        <TabsTrigger value="webhookDelivery" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Webhook className="size-4" /> <span className="hidden lg:inline">Delivery log</span>
        </TabsTrigger>
        <TabsTrigger value="emailTemplates" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Mail className="size-4" /> <span className="hidden lg:inline">Email templates</span>
        </TabsTrigger>
        <TabsTrigger value="security" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <ShieldCheck className="size-4" /> <span className="hidden sm:inline">{t('settings.tab.security')}</span>
        </TabsTrigger>
        <TabsTrigger value="anomalies" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <ShieldAlert className="size-4" /> <span className="hidden lg:inline">Anomaly detection</span>
        </TabsTrigger>
        <TabsTrigger value="ipAllowList" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <ShieldCheck className="size-4" /> <span className="hidden lg:inline">IP allow-list</span>
        </TabsTrigger>
        <TabsTrigger value="whiteLabel" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Palette className="size-4" /> <span className="hidden lg:inline">White-label</span>
        </TabsTrigger>
        <TabsTrigger value="i18n" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
          <Globe className="size-4" /> <span className="hidden sm:inline">{t('settings.tab.i18n')}</span>
        </TabsTrigger>
      </TabsList>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.15 }}
        >
          {tab === 'organization' && <OrganizationTab />}
          {tab === 'policies' && <PoliciesTab />}
          {tab === 'featureFlags' && <FeatureFlagsManager />}
          {tab === 'apiKeys' && <ApiKeysTab />}
          {tab === 'webhooks' && <WebhooksTab />}
          {tab === 'webhookDelivery' && <WebhookDeliveryLog />}
          {tab === 'emailTemplates' && <EmailTemplatesPanel />}
          {tab === 'security' && <SecurityTab />}
          {tab === 'anomalies' && <AnomalyDetectionPanel />}
          {tab === 'ipAllowList' && <IpAllowListPanel />}
          {tab === 'whiteLabel' && <WhiteLabelPanel />}
          {tab === 'i18n' && <I18nTab />}
        </motion.div>
      </AnimatePresence>
    </Tabs>
  );
}

function OrganizationTab() {
  const { t } = useLocale();
  return (
    <div className="surface-card p-6 space-y-4">
      <h3 className="font-semibold">{t('settings.tab.organization')}</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>{t('settings.org.name')}</Label>
          <Input defaultValue={CURRENT_ORG.name} className="h-10 rounded-2xl" />
        </div>
        <div className="space-y-2">
          <Label>{t('settings.org.slug')}</Label>
          <Input defaultValue={CURRENT_ORG.slug} className="h-10 rounded-2xl font-mono" />
        </div>
        <div className="space-y-2">
          <Label>{t('settings.org.plan')}</Label>
          <Input defaultValue={CURRENT_ORG.plan} disabled className="h-10 rounded-2xl capitalize" />
        </div>
        <div className="space-y-2">
          <Label>{t('common.created')}</Label>
          <Input defaultValue={formatDate(CURRENT_ORG.createdAt, 'en')} disabled className="h-10 rounded-2xl tnum" />
        </div>
      </div>
      <div className="flex justify-end pt-2">
        <Button className="rounded-full gap-2" onClick={() => toast.success('Saved (demo)')}>
          {t('common.save')}
        </Button>
      </div>
    </div>
  );
}

function PoliciesTab() {
  const { t } = useLocale();
  const { data: policiesData } = usePolicies();
  const policies = policiesData?.items ?? [];
  const { data: productsData } = useProducts();
  const products = productsData?.items ?? [];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button className="rounded-full gap-2" onClick={() => toast.info('New policy (demo)')}>
          <Plus className="size-4" /> {t('settings.policies.create')}
        </Button>
      </div>
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                <th className="text-start font-medium px-4 py-3">{t('settings.policies.col.name')}</th>
                <th className="text-start font-medium px-4 py-3">{t('settings.policies.col.type')}</th>
                <th className="text-start font-medium px-4 py-3 hidden md:table-cell">{t('settings.policies.col.duration')}</th>
                <th className="text-start font-medium px-4 py-3">{t('settings.policies.col.seats')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('settings.policies.col.heartbeat')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('settings.policies.col.grace')}</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p) => (
                <tr key={p.id} className="border-t border-[var(--border)] hover:bg-[var(--accent)]/40">
                  <td className="px-4 py-3">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{products.find((pr) => pr.id === p.productId)?.name}</div>
                  </td>
                  <td className="px-4 py-3"><Badge variant="outline" className="rounded-full">{p.type}</Badge></td>
                  <td className="px-4 py-3 hidden md:table-cell tnum text-[var(--muted-foreground)]">
                    {p.durationDays ? `${p.durationDays}d` : t('common.duration.forever')}
                  </td>
                  <td className="px-4 py-3 tnum"><span className="num-display">{p.maxActivations}</span></td>
                  <td className="px-4 py-3 hidden lg:table-cell tnum text-[var(--muted-foreground)]">{p.heartbeatHours}h</td>
                  <td className="px-4 py-3 hidden lg:table-cell tnum text-[var(--muted-foreground)]">{p.gracePeriodDays}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ApiKeysTab() {
  const { t } = useLocale();
  const [revealed, setRevealed] = useState<string | null>(null);
  const { data: apiKeysData } = useApiKeys();
  const apiKeys = apiKeysData ?? [];

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex items-start gap-3">
        <ShieldCheck className="size-5 text-[var(--warning)] shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="font-semibold text-sm">{t('settings.apiKeys.warning')}</div>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            Store immediately in Doppler / AWS Secrets Manager / Vault — never in source control.
          </p>
        </div>
        <Button className="rounded-full gap-2" onClick={() => {
          setRevealed('aegis_live_sk_4f9b2c8d1e7a3f6b9c2d5e8a1f4b7c3e');
          toast.success('API key created (demo)');
        }}>
          <Plus className="size-4" /> <span className="hidden sm:inline">{t('settings.apiKeys.create')}</span>
        </Button>
      </div>

      {revealed && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card p-4 border-2 border-[color-mix(in_oklch,var(--success)_30%,transparent)]"
        >
          <div className="flex items-center gap-2 mb-2">
            <Check className="size-4 text-[var(--success)]" />
            <span className="font-semibold text-sm">Key created — copy now</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 font-mono text-sm bg-[var(--muted)] rounded-xl p-2 break-all">
              {revealed}
            </code>
            <Button
              variant="outline"
              size="icon"
              className="rounded-xl"
              onClick={() => {
                navigator.clipboard?.writeText(revealed);
                toast.success(t('common.copied'));
              }}
            >
              <Copy className="size-4" />
            </Button>
          </div>
        </motion.div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                <th className="text-start font-medium px-4 py-3">{t('settings.apiKeys.col.name')}</th>
                <th className="text-start font-medium px-4 py-3 hidden md:table-cell">{t('settings.apiKeys.col.scopes')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('settings.apiKeys.col.lastUsed')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('settings.apiKeys.col.created')}</th>
                <th className="text-end font-medium px-4 py-3">{t('settings.apiKeys.col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {apiKeys.map((k) => (
                <tr key={k.id} className={cn('border-t border-[var(--border)] hover:bg-[var(--accent)]/40', k.revoked && 'opacity-50')}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{k.name}</div>
                    <div className="text-xs font-mono text-[var(--muted-foreground)]">{k.prefix}••••••••</div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {k.scopes.map((s) => (
                        <Badge key={s} variant="outline" className="rounded-full font-mono text-[10px]">{s}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell tnum text-[var(--muted-foreground)]">
                    {k.lastUsedAt ? formatDate(k.lastUsedAt, 'en') : '—'}
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell tnum text-[var(--muted-foreground)]">
                    {formatDate(k.createdAt, 'en')}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        onClick={() => toast.info('Rotating key (demo)')}
                        disabled={k.revoked}
                        aria-label={t('settings.apiKeys.rotate')}
                      >
                        <RotateCw className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full text-[var(--destructive)]"
                        onClick={() => toast.error('Revoking key (demo)')}
                        disabled={k.revoked}
                        aria-label={t('settings.apiKeys.revoke')}
                      >
                        <Ban className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function WebhooksTab() {
  const { t } = useLocale();
  const { data: webhooksData } = useWebhooks();
  const webhookEndpoints = webhooksData ?? [];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button className="rounded-full gap-2" onClick={() => toast.info('Add endpoint (demo)')}>
          <Plus className="size-4" /> {t('settings.webhooks.create')}
        </Button>
      </div>
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                <th className="text-start font-medium px-4 py-3">{t('settings.webhooks.col.url')}</th>
                <th className="text-start font-medium px-4 py-3 hidden md:table-cell">{t('settings.webhooks.col.events')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('settings.webhooks.col.secret')}</th>
                <th className="text-start font-medium px-4 py-3">{t('settings.webhooks.col.status')}</th>
              </tr>
            </thead>
            <tbody>
              {webhookEndpoints.map((w) => (
                <tr key={w.id} className="border-t border-[var(--border)] hover:bg-[var(--accent)]/40">
                  <td className="px-4 py-3 font-mono text-xs break-all">{w.url}</td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {w.events.map((e) => (
                        <Badge key={e} variant="outline" className="rounded-full font-mono text-[10px]">{e}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell font-mono text-xs text-[var(--muted-foreground)]">
                    {w.signingSecret}
                  </td>
                  <td className="px-4 py-3">
                    <Switch checked={w.active} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SecurityTab() {
  const { t } = useLocale();
  const [totpOpen, setTotpOpen] = useState(false);
  const [registeringPasskey, setRegisteringPasskey] = useState(false);

  // ── Passkey registration (real WebAuthn via navigator.credentials) ──
  async function registerPasskey() {
    setRegisteringPasskey(true);
    try {
      if (!('credentials' in navigator) || !navigator.credentials.create) {
        toast.error('WebAuthn not supported in this browser');
        return;
      }

      // 1. Fetch registration options
      const optionsRes = await fetch('/api/v1/passkey/register/options', { method: 'POST' });
      if (!optionsRes.ok) throw new Error('Failed to fetch registration options');
      const optionsJson = await optionsRes.json();
      const options = optionsJson.data;

      // 2. Convert base64url → Uint8Array
      const b64urlToBytes = (s: string) => {
        const padded = s + '='.repeat((4 - (s.length % 4)) % 4);
        const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return bytes;
      };
      const bytesToB64url = (bytes: Uint8Array) => {
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      };

      // 3. Call navigator.credentials.create()
      const publicKey: PublicKeyCredentialCreationOptions = {
        challenge: b64urlToBytes(options.challenge),
        rp: options.rp,
        user: {
          id: b64urlToBytes(options.user.id),
          name: options.user.name,
          displayName: options.user.displayName,
        },
        pubKeyCredParams: options.pubKeyCredParams,
        timeout: options.timeout,
        excludeCredentials: options.excludeCredentials.map((c: any) => ({
          type: c.type, id: b64urlToBytes(c.id),
        })),
        authenticatorSelection: options.authenticatorSelection,
        attestation: options.attestation,
      };

      const credential = await navigator.credentials.create({ publicKey }) as PublicKeyCredential | null;
      if (!credential) throw new Error('No credential returned');

      // 4. Serialize + verify on server
      const response = credential.response as AuthenticatorAttestationResponse;
      const verifyRes = await fetch('/api/v1/passkey/register/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          credential: {
            id: credential.id,
            rawId: bytesToB64url(new Uint8Array(credential.rawId)),
            type: credential.type,
            response: {
              attestationObject: bytesToB64url(new Uint8Array(response.attestationObject)),
              clientDataJSON: bytesToB64url(new Uint8Array(response.clientDataJSON)),
              transports: response.getTransports?.() ?? [],
            },
            authenticatorAttachment: credential.authenticatorAttachment,
          },
        }),
      });

      if (!verifyRes.ok) {
        const err = await verifyRes.json().catch(() => ({}));
        throw new Error(err.error?.message ?? 'Verification failed');
      }

      toast.success('Passkey registered', {
        description: `Added ${credential.authenticatorAttachment ?? 'authenticator'} — use it to sign in`,
      });
    } catch (e) {
      if ((e as Error).name === 'AbortError' || (e as Error).name === 'NotAllowedError') {
        toast.info('Passkey registration cancelled');
      } else {
        toast.error('Passkey registration failed', { description: (e as Error).message });
      }
    } finally {
      setRegisteringPasskey(false);
    }
  }

  return (
    <div className="space-y-4">
      <SecurityRow
        icon={Fingerprint}
        title={t('settings.security.passkey')}
        desc={t('settings.security.passkey.desc')}
        status="Enrolled"
        statusVariant="success"
        action={registeringPasskey ? 'Registering…' : 'Add passkey'}
        onAction={registerPasskey}
      />
      <SecurityRow
        icon={KeyRound}
        title={t('settings.security.totp')}
        desc={t('settings.security.totp.desc')}
        status="Enrolled"
        statusVariant="success"
        action={t('common.edit')}
        onAction={() => setTotpOpen(true)}
      />
      <SecurityRow
        icon={ShieldCheck}
        title={t('settings.security.backup')}
        desc={t('settings.security.backup.desc')}
        status="8 / 10 remaining"
        statusVariant="warning"
        action={t('settings.security.recovery')}
        onAction={() => setTotpOpen(true)}
      />
      <TotpEnrollmentDialog open={totpOpen} onOpenChange={setTotpOpen} />
    </div>
  );
}

function SecurityRow({
  icon: Icon,
  title,
  desc,
  status,
  statusVariant,
  action,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  status: string;
  statusVariant: 'success' | 'warning';
  action: string;
  onAction?: () => void;
}) {
  return (
    <div className="surface-card p-5 flex items-start gap-4">
      <div className="size-11 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center shrink-0">
        <Icon className="size-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h4 className="font-semibold">{title}</h4>
          <span className={cn(
            'text-xs font-medium rounded-full px-2 py-0.5',
            statusVariant === 'success'
              ? 'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]'
              : 'bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[var(--warning)]'
          )}>{status}</span>
        </div>
        <p className="text-sm text-[var(--muted-foreground)] mt-1">{desc}</p>
      </div>
      <Button variant="outline" className="rounded-full" onClick={() => onAction ? onAction() : toast.info(`${action} (demo)`)}>
        {action}
      </Button>
    </div>
  );
}

function I18nTab() {
  const { t } = useLocale();
  const { locale, setLocale } = useLocaleHook();
  return (
    <div className="space-y-4">
      <div className="surface-card p-6">
        <h3 className="font-semibold flex items-center gap-2">
          <Globe className="size-4" />
          {t('settings.i18n.title')}
        </h3>
        <p className="text-sm text-[var(--muted-foreground)] mt-1">{t('settings.i18n.subtitle')}</p>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {LOCALES.map((l) => {
            const active = locale === l;
            const isRtl = l === 'ar';
            return (
              <button
                key={l}
                onClick={() => setLocale(l)}
                className={cn(
                  'rounded-2xl p-4 border-2 text-start transition-colors flex items-center gap-3',
                  active ? 'border-[var(--primary)] bg-[var(--accent)]' : 'border-[var(--border)] hover:bg-[var(--accent)]/40'
                )}
              >
                <span className="text-2xl">{LOCALE_FLAGS[l]}</span>
                <div className="flex-1">
                  <div className="font-semibold">{LOCALE_LABELS[l]}</div>
                  <div className="text-xs text-[var(--muted-foreground)]" dir={isRtl ? 'rtl' : 'ltr'}>
                    {l === 'en' && 'Sign in to Aegis'}
                    {l === 'fr' && 'Se connecter à Aegis'}
                    {l === 'ar' && 'تسجيل الدخول إلى Aegis'}
                    {l === 'ru' && 'Вход в Aegis'}
                    {l === 'zh-Hans' && '登录 Aegis'}
                  </div>
                </div>
                {isRtl && <Badge variant="outline" className="rounded-full text-[10px]">RTL</Badge>}
                {active && <Check className="size-5 text-[var(--primary)]" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="surface-card p-5 flex items-start gap-3">
        <Globe className="size-5 text-[var(--info)] shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold text-sm">{t('settings.i18n.rtl')}</div>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">{t('settings.i18n.rtl.desc')}</p>
        </div>
      </div>
    </div>
  );
}
