'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  KeyRound,
  MonitorSmartphone,
  Wallet,
  CreditCard,
  Download,
  Copy,
  Check,
  Lock,
  Unlock,
  Eraser,
  FileText,
  Globe,
  Sun,
  Moon,
  LogOut,
  ChevronRight,
  Shield,
  Bell,
  AlertTriangle,
  type LucideIcon,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useTheme } from 'next-themes';
import {
  customers,
  licenses,
  machines,
  walletTransactions,
  products,
  policies,
  type License,
  type Machine,
  type WalletTransaction,
} from '@/lib/mock-data';
import { LicenseStatusBadge, MachineLockBadge, TransactionStatusBadge } from './status-badges';
import { AegisMark } from './aegis-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatCurrency, formatDate, formatDateTime, maskKey } from '@/lib/format';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Customer Portal — the self-service surface for end customers.
 *
 * Per master spec §8.6:
 *   - View owned licenses and their entitlements/expiry
 *   - View and deactivate activated machines
 *   - Manage subscription and payment method (Stripe Customer Portal)
 *   - Download the current license file / re-copy the license key
 *   - View invoices and download receipts
 *   - Language switcher persists to Customer.locale
 *
 * In the target architecture this is apps/portal — a separate Next.js app
 * with its own [locale] routing. In this single-app demo, we render it as
 * a view triggered from the command palette ("Open customer portal") to
 * demonstrate the UX without a separate build target.
 */

type PortalTab = 'licenses' | 'machines' | 'wallet' | 'invoices' | 'settings';

export function CustomerPortal({ customerId = 'cus_001' }: { customerId?: string }) {
  const { t, locale, dir } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = useState<PortalTab>('licenses');

  const customer = customers.find((c) => c.id === customerId);
  if (!customer) {
    return <div className="p-8 text-center text-[var(--muted-foreground)]">Customer not found</div>;
  }

  const customerLicenses = licenses.filter((l) => l.customerId === customerId);
  const customerMachines = machines.filter((m) =>
    customerLicenses.some((l) => l.id === m.licenseId)
  );
  const customerTxns = walletTransactions.filter((w) => w.customerId === customerId);

  return (
    <div className="min-h-screen bg-[var(--canvas)]" dir={dir}>
      {/* Portal top bar — distinct from admin top bar; customer-facing */}
      <header className="sticky top-0 z-30 glass-bar border-b border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <AegisMark size={32} />
          <div className="min-w-0">
            <div className="font-display font-bold text-lg leading-none">Aegis</div>
            <div className="text-[10px] text-[var(--muted-foreground)]">Customer portal</div>
          </div>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" className="rounded-full gap-2" aria-label="Notifications">
            <Bell className="size-4" />
          </Button>
          <Select value={locale} onValueChange={(v) => window.dispatchEvent(new CustomEvent('aegis:set-locale', { detail: v }))}>
            <SelectTrigger className="w-[110px] h-9 rounded-full" aria-label="Language">
              <Globe className="size-3.5" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              <SelectItem value="en">🇬🇧 EN</SelectItem>
              <SelectItem value="fr">🇫🇷 FR</SelectItem>
              <SelectItem value="ar">🇸🇦 AR</SelectItem>
              <SelectItem value="ru">🇷🇺 RU</SelectItem>
              <SelectItem value="zh-Hans">🇨🇳 ZH</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full size-9"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
          >
            <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          </Button>
          <div className="hidden sm:flex items-center gap-2 ps-2">
            <span className="text-base">{customer.countryFlag}</span>
            <div className="leading-tight">
              <div className="text-sm font-medium">{customer.name}</div>
              <div className="text-[10px] text-[var(--muted-foreground)]">{customer.email}</div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Hero card — wallet balance + plan */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card p-6 relative overflow-hidden"
        >
          <div className="absolute -top-1/3 -end-1/4 size-2/3 rounded-full bg-gradient-to-br from-[var(--primary)]/10 to-transparent" />
          <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {t('common.balance')}
              </div>
              <div className="num-display text-4xl leading-none">
                {formatCurrency(customer.walletBalanceCents, locale)}
              </div>
              <Button size="sm" className="mt-3 rounded-full gap-2">
                <Wallet className="size-3.5" /> {t('wallet.addFunds')}
              </Button>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {t('common.plan')}
              </div>
              <div className="num-display text-2xl capitalize">{customer.plan}</div>
              <Badge variant="outline" className="mt-2 rounded-full">
                {customer.stripeCustomerId ? 'Stripe linked' : 'No Stripe'}
              </Badge>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {t('nav.licenses')}
              </div>
              <div className="num-display text-2xl">{customerLicenses.length}</div>
              <div className="text-xs text-[var(--muted-foreground)] mt-2">
                {customerMachines.length} {t('nav.machines').toLowerCase()}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Tabs */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as PortalTab)}>
          <TabsList className="bg-[var(--surface)] p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
            <TabsTrigger value="licenses" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <KeyRound className="size-4" /> {t('nav.licenses')}
            </TabsTrigger>
            <TabsTrigger value="machines" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <MonitorSmartphone className="size-4" /> {t('nav.machines')}
            </TabsTrigger>
            <TabsTrigger value="wallet" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <Wallet className="size-4" /> {t('nav.wallet')}
            </TabsTrigger>
            <TabsTrigger value="invoices" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <FileText className="size-4" /> Invoices
            </TabsTrigger>
            <TabsTrigger value="settings" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <Shield className="size-4" /> {t('nav.settings')}
            </TabsTrigger>
          </TabsList>

          {/* Licenses tab */}
          <TabsContent value="licenses" className="mt-4 space-y-3">
            {customerLicenses.map((license) => (
              <PortalLicenseCard key={license.id} license={license} locale={locale} t={t} />
            ))}
            {customerLicenses.length === 0 && (
              <EmptyState icon={KeyRound} message="No licenses yet" />
            )}
          </TabsContent>

          {/* Machines tab */}
          <TabsContent value="machines" className="mt-4 space-y-3">
            {customerMachines.map((m) => (
              <PortalMachineCard key={m.id} machine={m} locale={locale} t={t} />
            ))}
            {customerMachines.length === 0 && (
              <EmptyState icon={MonitorSmartphone} message="No activated machines" />
            )}
          </TabsContent>

          {/* Wallet tab */}
          <TabsContent value="wallet" className="mt-4">
            <div className="surface-card overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--border)]">
                <h3 className="font-semibold">{t('wallet.transactions')}</h3>
                <p className="text-xs text-[var(--muted-foreground)]">{t('wallet.transactions.subtitle')}</p>
              </div>
              <div className="overflow-x-auto scroll-soft">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                      <th className="text-start font-medium px-4 py-3">{t('wallet.col.time')}</th>
                      <th className="text-start font-medium px-4 py-3">{t('wallet.col.type')}</th>
                      <th className="text-start font-medium px-4 py-3">{t('wallet.col.amount')}</th>
                      <th className="text-start font-medium px-4 py-3 hidden md:table-cell">{t('wallet.col.provider')}</th>
                      <th className="text-start font-medium px-4 py-3">{t('wallet.col.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customerTxns.map((tx) => (
                      <tr key={tx.id} className="border-t border-[var(--border)]">
                        <td className="px-4 py-3 tnum text-[var(--muted-foreground)]">{formatDateTime(tx.createdAt, locale)}</td>
                        <td className="px-4 py-3 text-xs font-medium uppercase">{tx.type}</td>
                        <td className="px-4 py-3 tnum">
                          <span className={cn('num-display', tx.amountCents >= 0 ? 'text-[var(--success)]' : 'text-[var(--destructive)]')}>
                            {tx.amountCents >= 0 ? '+' : '−'}{formatCurrency(Math.abs(tx.amountCents), locale)}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <Badge variant="outline" className="rounded-full font-normal">{tx.provider}</Badge>
                        </td>
                        <td className="px-4 py-3"><TransactionStatusBadge status={tx.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          {/* Invoices tab */}
          <TabsContent value="invoices" className="mt-4 space-y-3">
            {customerTxns
              .filter((tx) => tx.type === 'DEPOSIT' && tx.provider === 'STRIPE' && tx.status === 'CONFIRMED')
              .map((tx) => (
                <div key={tx.id} className="surface-card p-4 flex items-center gap-3">
                  <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
                    <FileText className="size-4.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">Invoice {tx.providerRef}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{formatDate(tx.createdAt, locale)} · {formatCurrency(tx.amountCents, locale)}</div>
                  </div>
                  <Button variant="ghost" size="sm" className="rounded-full gap-2" onClick={() => toast.success('Receipt downloaded (demo)')}>
                    <Download className="size-3.5" /> PDF
                  </Button>
                </div>
              ))}
            {customerTxns.filter((tx) => tx.type === 'DEPOSIT' && tx.provider === 'STRIPE').length === 0 && (
              <EmptyState icon={FileText} message="No invoices yet" />
            )}
          </TabsContent>

          {/* Settings tab */}
          <TabsContent value="settings" className="mt-4 space-y-4">
            <div className="surface-card p-5">
              <h3 className="font-semibold mb-3">Subscription management</h3>
              <p className="text-sm text-[var(--muted-foreground)] mb-4">
                Manage your payment method, billing cycle, and past invoices via the Stripe Customer Portal.
              </p>
              <Button className="rounded-full gap-2">
                <CreditCard className="size-4" /> Open Stripe Customer Portal
              </Button>
            </div>

            <div className="surface-card p-5">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <AlertTriangle className="size-4 text-[var(--warning)]" />
                Danger zone
              </h3>
              <div className="space-y-2">
                <Button variant="outline" className="w-full justify-start rounded-2xl gap-2 text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]">
                  <LogOut className="size-4 flip-rtl" /> Sign out of all devices
                </Button>
                <Button variant="outline" className="w-full justify-start rounded-2xl gap-2 text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]">
                  <Eraser className="size-4" /> Request account deletion
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function PortalLicenseCard({
  license,
  locale,
  t,
}: {
  license: License;
  locale: string;
  t: (key: never) => string;
}) {
  const { reducedMotion } = useMotionPrefs();
  const [copied, setCopied] = useState(false);
  const product = products.find((p) => p.id === license.productId);
  const policy = policies.find((p) => p.id === license.policyId);
  const machineCount = machines.filter((m) => m.licenseId === license.id).length;

  function copyKey() {
    navigator.clipboard?.writeText(license.key);
    setCopied(true);
    toast.success('License key copied');
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="surface-card p-5"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">{product?.name}</div>
          <div className="font-mono text-sm mt-1 select-all">{license.key}</div>
        </div>
        <LicenseStatusBadge status={license.status} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <Field label={t('common.policy' as never)} value={policy?.name ?? '—'} />
        <Field label={t('common.expires' as never)} value={license.expiresAt ? formatDate(license.expiresAt, locale) : t('common.duration.forever' as never)} />
        <Field label={t('common.seats' as never)} value={String(machineCount)} />
        <Field label={t('common.features' as never)} value={(license.entitlements.features ?? []).join(', ') || '—'} />
      </div>

      <div className="flex items-center gap-2 mt-4 pt-3 border-t border-[var(--border)]">
        <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={copyKey}>
          {copied ? <Check className="size-3.5 text-[var(--success)]" /> : <Copy className="size-3.5" />}
          {copied ? 'Copied' : 'Copy key'}
        </Button>
        <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => toast.success('License certificate downloaded (demo)')}>
          <Download className="size-3.5" /> Certificate
        </Button>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" className="rounded-full gap-2">
          View details <ChevronRight className="size-3.5 flip-rtl" />
        </Button>
      </div>
    </motion.div>
  );
}

function PortalMachineCard({
  machine,
  locale,
  t,
}: {
  machine: Machine;
  locale: string;
  t: (key: never) => string;
}) {
  const { reducedMotion } = useMotionPrefs();
  const [confirming, setConfirming] = useState(false);
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="surface-card p-4 flex items-center gap-3"
    >
      <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
        <MonitorSmartphone className="size-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{machine.name}</div>
        <div className="text-xs text-[var(--muted-foreground)] truncate font-mono">{maskKey(machine.fingerprint, 12)}</div>
        <div className="text-xs text-[var(--muted-foreground)] mt-0.5">
          {machine.os} · {t('common.lastSeen' as never)} {formatDateTime(machine.lastSeenAt, locale)}
        </div>
      </div>
      <MachineLockBadge state={machine.lockState} />
      {machine.lockState === 'NORMAL' && (
        <Button
          variant="outline"
          size="sm"
          className="rounded-full gap-2 text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]"
          onClick={() => {
            if (confirming) {
              toast.success('Machine deactivated (demo)', { description: 'Seat freed for re-activation' });
              setConfirming(false);
            } else {
              setConfirming(true);
              setTimeout(() => setConfirming(false), 3000);
            }
          }}
        >
          {confirming ? 'Confirm?' : <><Unlock className="size-3.5" /> Deactivate</>}
        </Button>
      )}
    </motion.div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-0.5">{label}</div>
      <div className="text-xs font-medium truncate">{value}</div>
    </div>
  );
}

function EmptyState({ icon: Icon, message }: { icon: LucideIcon; message: string }) {
  return (
    <div className="surface-card py-12 text-center text-[var(--muted-foreground)]">
      <Icon className="size-10 mx-auto mb-2 opacity-40" />
      <p className="text-sm">{message}</p>
    </div>
  );
}
