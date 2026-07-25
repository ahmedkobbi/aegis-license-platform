'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Eye, UserCog, Wallet as WalletIcon, KeyRound, Mail, Lock, AlertTriangle } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAppStore } from '@/stores/app-store';
import {
  useCustomers,
  useLicenses,
  useWalletTransactions,
  useChangeCustomerEmail,
  useInitiateCustomerPasswordReset,
} from '@/lib/hooks';
import { type Customer } from '@/lib/mock-data';
import { formatDate, formatCurrency, formatDateTime } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { TransactionStatusBadge } from './status-badges';
import { toast } from 'sonner';

export function CustomersView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const { enterPortal } = useAppStore();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Server-side list with search filter — replaces the old `customers` array + client-side filter.
  const { data, isLoading } = useCustomers({ q: query || undefined, page: 1, limit: 100 });
  const pageItems: Customer[] = data?.items ?? [];
  const total = data?.meta?.total ?? 0;

  // All licenses (used for per-customer counts + the detail drawer's licenses section).
  // There is no per-customer licenses endpoint yet, so we fetch once and filter client-side.
  const { data: licenseData } = useLicenses({ page: 1, limit: 100 });
  const allLicenses = licenseData?.items ?? [];

  // Wallet transactions scoped to the selected customer.
  const { data: txnData } = useWalletTransactions({
    customerId: selectedId ?? undefined,
    page: 1,
    limit: 100,
  });

  const selected = selectedId ? pageItems.find((c) => c.id === selectedId) ?? null : null;
  const selectedLicenses = selected ? allLicenses.filter((l) => l.customerId === selected.id) : [];
  const selectedTxns = selected ? (txnData?.items ?? []) : [];

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${t('common.search')}…`}
            className="h-10 rounded-full bg-[var(--accent)]/60 border-transparent ps-10"
          />
        </div>
        <div className="text-xs text-[var(--muted-foreground)] tnum">
          {t('customers.count', { count: total })}
        </div>
      </div>

      {isLoading && (
        <div className="surface-card p-8 text-center text-[var(--muted-foreground)]">Loading…</div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                <th className="text-start font-medium px-4 py-3">{t('customers.col.name')}</th>
                <th className="text-start font-medium px-4 py-3 hidden md:table-cell">{t('customers.col.plan')}</th>
                <th className="text-start font-medium px-4 py-3">{t('customers.col.licenses')}</th>
                <th className="text-start font-medium px-4 py-3">{t('customers.col.wallet')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('customers.col.created')}</th>
                <th className="text-end font-medium px-4 py-3">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((customer, i) => {
                const customerLicenses = allLicenses.filter((l) => l.customerId === customer.id);
                return (
                  <motion.tr
                    key={customer.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.02 }}
                    onClick={() => setSelectedId(customer.id)}
                    className="border-t border-[var(--border)] cursor-pointer hover:bg-[var(--accent)]/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{customer.countryFlag}</span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{customer.name ?? customer.email}</div>
                          <div className="text-xs text-[var(--muted-foreground)] truncate">{customer.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <Badge variant="outline" className="rounded-full capitalize">{customer.plan}</Badge>
                    </td>
                    <td className="px-4 py-3 tnum">
                      <span className="num-display">{customerLicenses.length}</span>
                    </td>
                    <td className="px-4 py-3 tnum">
                      <span className="num-display">{formatCurrency(customer.walletBalanceCents, locale)}</span>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-[var(--muted-foreground)] tnum">
                      {formatDate(customer.createdAt, locale)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        onClick={(e) => { e.stopPropagation(); setSelectedId(customer.id); }}
                        aria-label={t('common.view')}
                      >
                        <Eye className="size-4" />
                      </Button>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Sheet open={!!selectedId} onOpenChange={(o) => !o && setSelectedId(null)}>
        <SheetContent side="right" className="w-full sm:max-w-2xl p-0 bg-[var(--canvas)] border-s border-[var(--border)]">
          {selected && (
            <div className="h-full flex flex-col">
              <SheetHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-4xl">{selected.countryFlag}</span>
                    <div>
                      <SheetTitle className="font-display font-bold text-xl">{selected.name ?? selected.email}</SheetTitle>
                      <SheetDescription>{selected.email}</SheetDescription>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full gap-2"
                    onClick={() => {
                      enterPortal(selected.id);
                      toast.info('Impersonation started — time-boxed 15 min', {
                        description: t('customers.detail.impersonate.warning'),
                      });
                    }}
                  >
                    <UserCog className="size-3.5" />
                    <span className="hidden sm:inline">{t('customers.detail.impersonate')}</span>
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Badge variant="outline" className="rounded-full capitalize">{selected.plan}</Badge>
                  <Badge variant="outline" className="rounded-full">{selected.country}</Badge>
                  <Badge variant="outline" className="rounded-full">{selected.locale.toUpperCase()}</Badge>
                  <Badge variant="outline" className="rounded-full">
                    {selected.stripeCustomerId ? 'Stripe linked' : 'No Stripe'}
                  </Badge>
                </div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto scroll-soft px-6 py-5 space-y-6">
                {/* Profile actions — owner-only operations on this customer.
                    These exist as a separate section because email change
                    and password reset are *high-risk* actions that require
                    explicit confirmation. They're not buried in a generic
                    "edit" form. */}
                <ProfileActionsSection customerId={selected.id} customerName={selected.name ?? selected.email} currentEmail={selected.email} />

                {/* Wallet */}
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="size-8 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
                      <WalletIcon className="size-4" />
                    </div>
                    <h3 className="font-semibold">{t('customers.detail.wallet')}</h3>
                  </div>
                  <div className="surface-card p-4 flex items-end justify-between">
                    <div>
                      <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wide">{t('common.balance')}</div>
                      <div className="num-display text-3xl mt-1">{formatCurrency(selected.walletBalanceCents, locale)}</div>
                    </div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      {selectedTxns.length} transactions
                    </div>
                  </div>
                </section>

                {/* Licenses */}
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="size-8 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
                      <KeyRound className="size-4" />
                    </div>
                    <h3 className="font-semibold">{t('customers.detail.licenses')}</h3>
                  </div>
                  <ul className="space-y-2">
                    {selectedLicenses.map((l) => (
                      <li key={l.id} className="rounded-2xl p-3 bg-[var(--muted)]/50 flex items-center justify-between">
                        <div className="min-w-0">
                          <div className="font-mono text-xs truncate">{l.key}</div>
                          <div className="text-xs text-[var(--muted-foreground)]">
                            {l.status} · {l.machineCount} machines
                          </div>
                        </div>
                        <Badge variant="outline" className="rounded-full">{l.status}</Badge>
                      </li>
                    ))}
                    {selectedLicenses.length === 0 && (
                      <li className="text-sm text-[var(--muted-foreground)] py-3 text-center">{t('common.empty')}</li>
                    )}
                  </ul>
                </section>

                {/* Transactions */}
                <section>
                  <h3 className="font-semibold mb-3">{t('customers.detail.transactions')}</h3>
                  <ul className="space-y-2">
                    {selectedTxns.map((tx) => (
                      <li key={tx.id} className="rounded-2xl p-3 bg-[var(--muted)]/50 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium">
                            {tx.type === 'DEPOSIT' ? '+' : tx.type === 'REFUND' ? '−' : tx.type === 'ADJUSTMENT' ? (tx.amountCents >= 0 ? '+' : '−') : '−'}
                            {formatCurrency(Math.abs(tx.amountCents), locale)}
                          </div>
                          <div className="text-xs text-[var(--muted-foreground)]">
                            {tx.provider} · {formatDateTime(tx.createdAt, locale)}
                          </div>
                        </div>
                        <TransactionStatusBadge status={tx.status} />
                      </li>
                    ))}
                    {selectedTxns.length === 0 && (
                      <li className="text-sm text-[var(--muted-foreground)] py-3 text-center">{t('common.empty')}</li>
                    )}
                  </ul>
                </section>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ── ProfileActionsSection ───────────────────────────────────────────────
// Owner-only operations on a customer: change email + initiate password
// reset. Both are high-risk so they live in their own card with explicit
// confirmation flows — they're not mixed into a generic "edit customer"
// form where a misclick could change identity fields.

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

function ProfileActionsSection({
  customerId,
  customerName,
  currentEmail,
}: {
  customerId: string;
  customerName: string;
  currentEmail: string;
}) {
  const [emailOpen, setEmailOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [reason, setReason] = useState('');

  const emailMut = useChangeCustomerEmail(customerId);
  const resetMut = useInitiateCustomerPasswordReset(customerId);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) && newEmail !== currentEmail;

  const handleEmailChange = () => {
    if (!emailValid) return;
    emailMut.mutate(
      { email: newEmail, reason: reason || undefined },
      {
        onSuccess: () => {
          setEmailOpen(false);
          setNewEmail('');
          setReason('');
        },
      },
    );
  };

  const handleReset = () => {
    resetMut.mutate(undefined, {
      onSuccess: () => {
        setResetOpen(false);
      },
    });
  };

  return (
    <section>
      <div className="flex items-center gap-2 mb-3">
        <div className="size-8 rounded-xl bg-[var(--destructive)]/15 text-[var(--destructive)] grid place-items-center">
          <Lock className="size-4" />
        </div>
        <h3 className="font-semibold">Account Actions</h3>
      </div>

      <div className="surface-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium flex items-center gap-1.5">
              <Mail className="size-3.5 text-[var(--muted-foreground)]" />
              Email Address
            </div>
            <div className="text-xs text-[var(--muted-foreground)] mt-0.5 truncate">
              {currentEmail}
            </div>
            <p className="text-xs text-[var(--muted-foreground)] mt-1.5">
              Owner-only — resets email verification.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full gap-1.5 shrink-0"
            onClick={() => { setNewEmail(''); setReason(''); setEmailOpen(true); }}
          >
            <Mail className="size-3.5" />
            Change
          </Button>
        </div>

        <div className="h-px bg-[var(--border)]" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium flex items-center gap-1.5">
              <KeyRound className="size-3.5 text-[var(--muted-foreground)]" />
              Password
            </div>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              Send a single-use reset link — owner never sees the new password.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full gap-1.5 shrink-0"
            onClick={() => setResetOpen(true)}
          >
            <Lock className="size-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {/* Change email dialog */}
      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change customer email</DialogTitle>
            <DialogDescription>
              You&apos;re changing <strong>{customerName}</strong>&apos;s email. This affects license delivery, billing, and login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-new-email" className="text-xs">New email</Label>
              <Input
                id="cust-new-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="new@example.com"
                className="h-10 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-email-reason" className="text-xs">
                Reason <span className="text-[var(--muted-foreground)]">(optional, recorded in audit log)</span>
              </Label>
              <Input
                id="cust-email-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. customer typo during signup"
                className="h-10 rounded-xl"
                maxLength={500}
              />
            </div>
            <div className="rounded-xl bg-[var(--warning)]/10 border border-[var(--warning)]/30 p-2.5 text-xs text-[var(--warning)] flex items-start gap-2">
              <AlertTriangle className="size-3.5 mt-0.5 shrink-0" />
              <span>Email verification will be reset. The customer must re-verify before logging in.</span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" className="rounded-full" onClick={() => setEmailOpen(false)}>Cancel</Button>
            <Button
              className="rounded-full gap-1.5"
              disabled={!emailValid || emailMut.isPending}
              onClick={handleEmailChange}
            >
              {emailMut.isPending ? 'Changing…' : 'Change Email'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Password reset confirmation */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Initiate password reset?</DialogTitle>
            <DialogDescription>
              A single-use reset link will be emailed to <strong>{currentEmail}</strong>. The link expires in 1 hour.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-[var(--surface-2)] p-3 text-xs text-[var(--muted-foreground)] flex items-start gap-2">
            <Lock className="size-3.5 mt-0.5 shrink-0" />
            <span>
              For security, you will not see the new password. The customer chooses it themselves via the reset link.
            </span>
          </div>
          <DialogFooter>
            <Button variant="ghost" className="rounded-full" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              className="rounded-full gap-1.5"
              disabled={resetMut.isPending}
              onClick={handleReset}
            >
              {resetMut.isPending ? 'Sending…' : 'Send Reset Link'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
