'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Eye, UserCog, Wallet as WalletIcon, KeyRound } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAppStore } from '@/stores/app-store';
import { useCustomers, useLicenses, useWalletTransactions } from '@/lib/hooks';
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
