'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Download, CreditCard, Bitcoin, Copy, Info, Wallet as WalletIcon } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useWalletBalance, useWalletTransactions } from '@/lib/hooks';
import { type PaymentProvider } from '@/lib/mock-data';
import { TransactionStatusBadge } from './status-badges';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export function WalletView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [depositOpen, setDepositOpen] = useState(false);

  // Server-side aggregates + transactions — replaces the old client-side
  // `customers.reduce()` and `walletTransactions.filter().reduce()` calculations.
  const { data: balance, isLoading: balanceLoading } = useWalletBalance();
  const { data: txnData, isLoading: txnLoading } = useWalletTransactions({ page: 1, limit: 100 });
  const transactions = txnData?.items ?? [];

  const totalBalance = balance?.totalBalanceCents ?? 0;
  const stripeTotal = balance?.stripeTotalCents ?? 0;
  const nowpayTotal = balance?.nowpaymentsTotalCents ?? 0;
  const isLoading = balanceLoading || txnLoading;

  return (
    <div className="space-y-4">
      {/* Balance card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 surface-card p-6 relative overflow-hidden"
        >
          <div className="absolute -top-1/3 -end-1/4 size-2/3 rounded-full bg-gradient-to-br from-[var(--primary)]/10 to-transparent" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-2">
              <WalletIcon className="size-4 text-[var(--muted-foreground)]" />
              <span className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">{t('wallet.balance')}</span>
            </div>
            <div className="num-display text-5xl leading-none">{formatCurrency(totalBalance, locale)}</div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button className="rounded-full gap-2" onClick={() => setDepositOpen(true)}>
                <Plus className="size-4" /> {t('wallet.addFunds')}
              </Button>
              <Button variant="ghost" className="rounded-full gap-2" onClick={() => toast.success('Exported', { description: 'wallet-transactions.csv' })}>
                <Download className="size-4" />
                <span className="hidden sm:inline">{t('wallet.export')}</span>
              </Button>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="surface-card p-5 flex flex-col gap-3"
        >
          <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">By provider</div>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="size-8 rounded-xl bg-[color-mix(in_oklch,var(--info)_14%,transparent)] text-[var(--info)] grid place-items-center">
                <CreditCard className="size-4" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium">Stripe</div>
                <div className="text-xs text-[var(--muted-foreground)]">card, bank</div>
              </div>
              <div className="num-display text-lg">{formatCurrency(stripeTotal, locale)}</div>
            </div>
            <div className="flex items-center gap-3">
              <div className="size-8 rounded-xl bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[var(--warning)] grid place-items-center">
                <Bitcoin className="size-4" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium">NOWPayments</div>
                <div className="text-xs text-[var(--muted-foreground)]">BTC · ETH · USDT +</div>
              </div>
              <div className="num-display text-lg">{formatCurrency(nowpayTotal, locale)}</div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Ledger invariant note */}
      <div className="surface-card p-4 flex items-start gap-3">
        <Info className="size-5 text-[var(--info)] shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold text-sm">{t('wallet.ledger.note')}</div>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">{t('wallet.ledger.note.desc')}</p>
        </div>
      </div>

      {isLoading && (
        <div className="surface-card p-8 text-center text-[var(--muted-foreground)]">Loading…</div>
      )}

      {/* Transactions table */}
      <div className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)]">
          <h3 className="font-semibold">{t('wallet.transactions')}</h3>
          <p className="text-xs text-[var(--muted-foreground)]">{t('wallet.transactions.subtitle')}</p>
        </div>
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                <th className="text-start font-medium px-6 py-3">{t('wallet.col.time')}</th>
                <th className="text-start font-medium px-6 py-3">{t('wallet.col.type')}</th>
                <th className="text-start font-medium px-6 py-3">{t('wallet.col.amount')}</th>
                <th className="text-start font-medium px-6 py-3 hidden md:table-cell">{t('wallet.col.provider')}</th>
                <th className="text-start font-medium px-6 py-3 hidden lg:table-cell">{t('wallet.col.reference')}</th>
                <th className="text-start font-medium px-6 py-3">{t('wallet.col.status')}</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx: any, i: number) => {
                return (
                  <motion.tr
                    key={tx.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.02, 0.4) }}
                    className="border-t border-[var(--border)] hover:bg-[var(--accent)]/40"
                  >
                    <td className="px-6 py-3 tnum text-[var(--muted-foreground)]">
                      {formatDateTime(tx.createdAt, locale)}
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex flex-col">
                        <span className="text-xs font-medium uppercase">{tx.type}</span>
                        <span className="text-xs text-[var(--muted-foreground)]">
                          {tx.customerFlag} {tx.customerName ?? tx.customer ?? '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3 tnum">
                      <span className={cn(
                        'num-display text-base',
                        tx.amountCents >= 0 ? 'text-[var(--success)]' : 'text-[var(--destructive)]'
                      )}>
                        {tx.amountCents >= 0 ? '+' : '−'}{formatCurrency(Math.abs(tx.amountCents), locale)}
                      </span>
                    </td>
                    <td className="px-6 py-3 hidden md:table-cell">
                      <Badge variant="outline" className="rounded-full font-normal">
                        {tx.provider === 'STRIPE' ? <CreditCard className="size-3 me-1" /> : <Bitcoin className="size-3 me-1" />}
                        {tx.provider}
                      </Badge>
                    </td>
                    <td className="px-6 py-3 hidden lg:table-cell font-mono text-xs text-[var(--muted-foreground)]">
                      {tx.providerRef ?? '—'}
                    </td>
                    <td className="px-6 py-3">
                      <TransactionStatusBadge status={tx.status} />
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <DepositDialog open={depositOpen} onOpenChange={setDepositOpen} />
    </div>
  );
}

function DepositDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, locale } = useLocale();
  const [method, setMethod] = useState<PaymentProvider>('STRIPE');
  const [amount, setAmount] = useState('100');
  const [coin, setCoin] = useState('BTC');
  const [address] = useState(() => {
    // Fake BTC address for demo QR.
    return 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="font-display font-bold text-lg">{t('wallet.addFunds')}</DialogTitle>
          <DialogDescription>
            {t('wallet.subtitle')}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-5 space-y-4">
          {/* Method picker */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setMethod('STRIPE')}
              className={cn(
                'rounded-2xl p-4 border-2 text-start transition-colors',
                method === 'STRIPE' ? 'border-[var(--primary)] bg-[var(--accent)]' : 'border-[var(--border)] hover:bg-[var(--accent)]/40'
              )}
            >
              <CreditCard className="size-5 mb-2 text-[var(--info)]" />
              <div className="font-semibold text-sm">{t('wallet.deposit.method.stripe')}</div>
              <div className="text-xs text-[var(--muted-foreground)]">card · bank</div>
            </button>
            <button
              onClick={() => setMethod('NOWPAYMENTS')}
              className={cn(
                'rounded-2xl p-4 border-2 text-start transition-colors',
                method === 'NOWPAYMENTS' ? 'border-[var(--primary)] bg-[var(--accent)]' : 'border-[var(--border)] hover:bg-[var(--accent)]/40'
              )}
            >
              <Bitcoin className="size-5 mb-2 text-[var(--warning)]" />
              <div className="font-semibold text-sm">{t('wallet.deposit.method.nowpayments')}</div>
              <div className="text-xs text-[var(--muted-foreground)]">300+ coins</div>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t('wallet.deposit.amount')}</Label>
              <div className="relative">
                <span className="absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]">$</span>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-10 rounded-2xl ps-7 tnum"
                />
              </div>
            </div>
            {method === 'NOWPAYMENTS' && (
              <div className="space-y-2">
                <Label>{t('wallet.deposit.coin')}</Label>
                <Select value={coin} onValueChange={setCoin}>
                  <SelectTrigger className="h-10 rounded-2xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl">
                    <SelectItem value="BTC">Bitcoin (BTC)</SelectItem>
                    <SelectItem value="ETH">Ethereum (ETH)</SelectItem>
                    <SelectItem value="USDT">Tether (USDT)</SelectItem>
                    <SelectItem value="USDC">USD Coin (USDC)</SelectItem>
                    <SelectItem value="SOL">Solana (SOL)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {method === 'NOWPAYMENTS' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-2xl p-4 bg-[var(--muted)]/50 flex flex-col items-center gap-3"
            >
              <div className="text-xs text-[var(--muted-foreground)]">{t('wallet.deposit.scan')}</div>
              <div className="bg-white p-3 rounded-2xl">
                <QRCodeSVG value={`bitcoin:${address}?amount=${(Number(amount) / 65000).toFixed(8)}`} size={140} />
              </div>
              <div className="font-mono text-xs break-all text-center max-w-full">
                {address}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full gap-2"
                onClick={() => {
                  navigator.clipboard?.writeText(address);
                  toast.success(t('common.copied'));
                }}
              >
                <Copy className="size-3.5" />
                {t('common.copy')}
              </Button>
              <div className="text-xs text-[var(--muted-foreground)] text-center">
                IPN webhook verified → atomic ledger insert + balance update
              </div>
            </motion.div>
          )}

          {method === 'STRIPE' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-2xl p-4 bg-[var(--muted)]/50 text-sm text-[var(--muted-foreground)]"
            >
              Redirects to Stripe Checkout. On success, a webhook fires <code className="font-mono text-xs">checkout.session.completed</code> which atomically credits the wallet ledger.
            </motion.div>
          )}
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button className="rounded-full gap-2" onClick={() => {
            onOpenChange(false);
            toast.success('Deposit initiated', {
              description: method === 'STRIPE'
                ? 'Redirecting to Stripe Checkout (demo)'
                : 'Awaiting blockchain confirmations (demo)',
            });
          }}>
            {method === 'STRIPE' ? <CreditCard className="size-4" /> : <Bitcoin className="size-4" />}
            {t('wallet.deposit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
