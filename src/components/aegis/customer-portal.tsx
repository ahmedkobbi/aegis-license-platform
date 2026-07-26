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
  LifeBuoy,
  Send,
  Plus,
  UserCircle,
  type LucideIcon,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useTheme } from 'next-themes';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePortalDashboard, usePortalDeactivateMachine, usePortalSubmitTicket, type PortalDashboard } from '@/lib/hooks';
import { type License, type Machine, type WalletTransaction } from '@/lib/types';;
import { LicenseStatusBadge, MachineLockBadge, TransactionStatusBadge } from './status-badges';
import { AegisMark } from './aegis-mark';
import { ProfileView } from './profile-view';
import { Button } from '@/components/ui/button';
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

type PortalTab = 'licenses' | 'machines' | 'wallet' | 'invoices' | 'support' | 'profile' | 'settings';

export function CustomerPortal({ customerId: _customerId }: { customerId?: string }) {
  // customerId prop is IGNORED — the server reads it from the JWT session.
  // This is the security boundary: the client cannot request another
  // customer's data. The prop is kept for backward compat with existing
  // call sites that pass it, but it's a no-op now.
  const { data: portal, isLoading } = usePortalDashboard();
  const { t, locale, dir } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = useState<PortalTab>('licenses');

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--canvas)] grid place-items-center" dir={dir}>
        <div className="text-[var(--muted-foreground)]">Loading portal…</div>
      </div>
    );
  }
  if (!portal) {
    return (
      <div className="min-h-screen bg-[var(--canvas)] grid place-items-center" dir={dir}>
        <div className="text-[var(--destructive)]">Failed to load portal data.</div>
      </div>
    );
  }

  const { customer, wallet, licenses, machines, transactions, tickets } = portal;
  void _customerId; // explicitly void — see comment above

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
                {formatCurrency(wallet.balanceCents, locale)}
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
                {customer.plan === 'enterprise' ? 'Enterprise' : 'Standard'}
              </Badge>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {t('nav.licenses')}
              </div>
              <div className="num-display text-2xl">{licenses.length}</div>
              <div className="text-xs text-[var(--muted-foreground)] mt-2">
                {machines.length} {t('nav.machines').toLowerCase()}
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
            <TabsTrigger value="support" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <LifeBuoy className="size-4" /> Support
            </TabsTrigger>
            <TabsTrigger value="profile" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <UserCircle className="size-4" /> Profile
            </TabsTrigger>
            <TabsTrigger value="settings" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
              <Shield className="size-4" /> {t('nav.settings')}
            </TabsTrigger>
          </TabsList>

          {/* Licenses tab */}
          <TabsContent value="licenses" className="mt-4 space-y-3">
            {licenses.map((license) => (
              <PortalLicenseCard key={license.id} license={license} locale={locale} t={t} />
            ))}
            {licenses.length === 0 && (
              <EmptyState icon={KeyRound} message="No licenses yet" />
            )}
          </TabsContent>

          {/* Machines tab */}
          <TabsContent value="machines" className="mt-4 space-y-3">
            {machines.map((m) => (
              <PortalMachineCard key={m.id} machine={m} locale={locale} t={t} />
            ))}
            {machines.length === 0 && (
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
                    {transactions.map((tx) => (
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
                        <td className="px-4 py-3"><TransactionStatusBadge status={tx.status as 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          {/* Invoices tab */}
          <TabsContent value="invoices" className="mt-4 space-y-3">
            {transactions
              .filter((tx) => tx.type === 'DEPOSIT' && tx.provider === 'STRIPE' && tx.status === 'CONFIRMED')
              .map((tx) => (
                <div key={tx.id} className="surface-card p-4 flex items-center gap-3">
                  <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
                    <FileText className="size-4.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">Invoice {tx.id.slice(-8).toUpperCase()}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{formatDate(tx.createdAt, locale)} · {formatCurrency(tx.amountCents, locale)}</div>
                  </div>
                  <Button variant="ghost" size="sm" className="rounded-full gap-2" onClick={() => toast.success('Receipt downloaded (demo)')}>
                    <Download className="size-3.5" /> PDF
                  </Button>
                </div>
              ))}
            {transactions.filter((tx) => tx.type === 'DEPOSIT' && tx.provider === 'STRIPE').length === 0 && (
              <EmptyState icon={FileText} message="No invoices yet" />
            )}
          </TabsContent>

          {/* Settings tab */}
          {/* Support tab — submit a ticket + view existing tickets */}
          <TabsContent value="support" className="mt-4 space-y-4">
            <PortalSupportTab customerName={customer.name ?? customer.email} tickets={tickets} />
          </TabsContent>

          {/* Profile tab — embeds the shared ProfileView component so the
              customer gets the exact same UI as staff (with the permission
              matrix enforced server-side). The email field renders as
              read-only for customer sessions; the customer can change
              their name + password here. */}
          <TabsContent value="profile" className="mt-4">
            <ProfileView />
          </TabsContent>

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
  license: PortalDashboard['licenses'][number];
  locale: string;
  t: (key: never) => string;
}) {
  const { reducedMotion } = useMotionPrefs();
  const [copied, setCopied] = useState(false);
  // Portal data already includes productName + machineCount from the
  // server-side join — no need to call admin hooks (which the customer
  // role doesn't have scopes for anyway).
  const productName = license.productName;
  const machineCount = license.machineCount;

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
          <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">{productName}</div>
          <div className="font-mono text-sm mt-1 select-all">{license.key}</div>
        </div>
        <LicenseStatusBadge status={license.status as 'PENDING' | 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'SUSPENDED' | 'REVOKED' | 'BANNED'} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <Field label={t('common.policy' as never)} value={license.productSlug} />
        <Field label={t('common.expires' as never)} value={license.expiresAt ? formatDate(license.expiresAt, locale as any) : t('common.duration.forever' as never)} />
        <Field label={t('common.seats' as never)} value={String(machineCount)} />
        <Field label={t('common.features' as never)} value={(license.entitlements?.features as string[] | undefined ?? []).join(', ') || '—'} />
      </div>

      <div className="flex items-center gap-2 mt-4 pt-3 border-t border-[var(--border)]">
        <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={copyKey}>
          {copied ? <Check className="size-3.5 text-[var(--success)]" /> : <Copy className="size-3.5" />}
          {copied ? 'Copied' : 'Copy key'}
        </Button>
        <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => {
          // Per §8.6: "Download the current license file / re-copy the license key."
          // Generate a real .lic file from the certificate.
          const licContent = JSON.stringify({
            licenseKey: license.key,
            licenseId: license.id,
            issuedAt: license.issuedAt,
            expiresAt: license.expiresAt,
            entitlements: license.entitlements,
          }, null, 2);
          const blob = new Blob([licContent], { type: 'application/octet-stream' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${license.key}.lic`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success('License file downloaded', { description: `${license.key}.lic` });
        }}>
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
  machine: PortalDashboard['machines'][number];
  locale: string;
  t: (key: never) => string;
}) {
  const { reducedMotion } = useMotionPrefs();
  const [confirming, setConfirming] = useState(false);
  const deactivate = usePortalDeactivateMachine();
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
        <div className="text-xs text-[var(--muted-foreground)] truncate font-mono">{maskKey(machine.id, 12)}</div>
        <div className="text-xs text-[var(--muted-foreground)] mt-0.5">
          {machine.os} · {t('common.lastSeen' as never)} {formatDateTime(machine.lastSeenAt, locale as any)}
        </div>
      </div>
      <MachineLockBadge state={machine.lockState as 'NORMAL' | 'WARNED' | 'LOCKED' | 'WIPED'} />
      {machine.lockState === 'NORMAL' && (
        <Button
          variant="outline"
          size="sm"
          className="rounded-full gap-2 text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]"
          disabled={deactivate.isPending}
          onClick={() => {
            if (confirming) {
              deactivate.mutate(
                { machineId: machine.id },
                { onSuccess: () => setConfirming(false) },
              );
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

/**
 * Portal support tab — per master spec §8.11:
 *   "a 'Submit a ticket' / 'Report an issue' entry point in the customer portal."
 *
 * Shows the customer's existing tickets + a "new ticket" composer.
 */
function PortalSupportTab({ customerName, tickets }: { customerName: string; tickets: PortalDashboard['tickets'] }) {
  const { locale } = useLocale();
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [body, setBody] = useState('');
  void customerName;
  // tickets come from the server-scoped /portal/dashboard endpoint — already
  // filtered to this customer's tickets server-side. No client-side filtering.
  const customerTickets = tickets;

  const submitTicketMut = usePortalSubmitTicket();

  function submitTicket() {
    if (!subject.trim() || !body.trim()) {
      toast.error('Subject and description are required');
      return;
    }
    submitTicketMut.mutate(
      { subject, body, priority },
      {
        onSuccess: () => {
          setSubject('');
          setBody('');
          setPriority('NORMAL');
          setShowForm(false);
        },
      },
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold">Support tickets</h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            {customerTickets.length} ticket{customerTickets.length !== 1 ? 's' : ''} · response time &lt; 24h
          </p>
        </div>
        <Button className="rounded-full gap-2" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <ChevronRight className="size-4 rotate-90" /> : <Plus className="size-4" />}
          {showForm ? 'Cancel' : 'New ticket'}
        </Button>
      </div>

      {/* New ticket form */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="surface-card p-5 space-y-3 overflow-hidden"
          >
            <div className="space-y-2">
              <label className="text-xs font-medium">Subject</label>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
                className="h-10 rounded-2xl"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium">Priority</label>
              <div className="flex gap-2">
                {(['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPriority(p)}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                      priority === p
                        ? p === 'URGENT' ? 'bg-[var(--destructive)] text-white'
                          : p === 'HIGH' ? 'bg-[var(--warning)] text-white'
                          : p === 'NORMAL' ? 'bg-[var(--primary)] text-white'
                          : 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'bg-[var(--muted)]/50 text-[var(--muted-foreground)] hover:bg-[var(--accent)]/60'
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium">Description</label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Describe the issue in detail. Include steps to reproduce, expected behavior, and actual behavior."
                className="rounded-2xl min-h-[120px]"
              />
            </div>
            <Button className="rounded-full gap-2 w-full h-11" onClick={submitTicket}>
              <Send className="size-4" /> Submit ticket
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Existing tickets */}
      {customerTickets.length === 0 ? (
        <EmptyState icon={LifeBuoy} message="No support tickets yet" />
      ) : (
        <div className="space-y-2">
          {customerTickets.map((ticket) => (
            <div key={ticket.id} className="surface-card p-4">
              <div className="flex items-start justify-between gap-3 mb-1">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{ticket.subject}</div>
                  <div className="text-xs text-[var(--muted-foreground)]">
                    #{ticket.id.slice(-6).toUpperCase()} · Updated {formatDate(ticket.updatedAt, locale)}
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    'rounded-full text-[10px] shrink-0',
                    ticket.status === 'OPEN' && 'text-[var(--info)] border-[color-mix(in_oklch,var(--info)_30%,transparent)]',
                    ticket.status === 'RESOLVED' && 'text-[var(--success)] border-[color-mix(in_oklch,var(--success)_30%,transparent)]',
                    ticket.status === 'ESCALATED' && 'text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]'
                  )}
                >
                  {ticket.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
