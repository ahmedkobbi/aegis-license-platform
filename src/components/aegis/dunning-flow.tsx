'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  CreditCard,
  Clock,
  AlertTriangle,
  PauseCircle,
  CheckCircle2,
  RefreshCw,
  Mail,
  DollarSign,
  XCircle,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { formatCurrency, formatDateTime, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Dunning flow UI — per master spec §8.4:
 *   "Dunning flow: past_due → grace period (configurable) → auto-suspend →
 *    auto-reactivate on successful retry."
 *
 * Shows the full dunning state machine + per-customer dunning status with:
 *   - Current state (active / past_due / grace / suspended / reactivated)
 *   - Retry schedule (Stripe's 4-attempt default: 1d, 3d, 5d, 7d)
 *   - Time until next retry / suspension
 *   - Actions: retry now, extend grace, mark paid manually, send reminder
 *
 * The state machine:
 *   ACTIVE → (payment fails) → PAST_DUE → (grace period) → SUSPENDED
 *   SUSPENDED → (payment succeeds) → REACTIVATED → ACTIVE
 */

type DunningState = 'ACTIVE' | 'PAST_DUE' | 'GRACE_PERIOD' | 'SUSPENDED' | 'REACTIVATED';

interface DunningEntry {
  customerId: string;
  customerName: string;
  customerEmail: string;
  flag: string;
  state: DunningState;
  amountDueCents: number;
  currency: string;
  invoiceId: string;
  failedAt: string;
  nextRetryAt: string | null;
  retryAttempt: number; // 1-4
  maxRetries: number;
  gracePeriodEndsAt: string | null;
  suspendedAt: string | null;
}

const MOCK_DUNNING: DunningEntry[] = [
  {
    customerId: 'cus_006', customerName: 'Fedor Ivanov', customerEmail: 'fedor.ivanov@moscow.ru', flag: '🇷🇺',
    state: 'PAST_DUE', amountDueCents: 4900, currency: 'USD', invoiceId: 'in_stripe_4452',
    failedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    nextRetryAt: new Date(Date.now() + 1 * 86400_000).toISOString(),
    retryAttempt: 1, maxRetries: 4,
    gracePeriodEndsAt: new Date(Date.now() + 5 * 86400_000).toISOString(),
    suspendedAt: null,
  },
  {
    customerId: 'cus_004', customerName: 'Daria Kowalski', customerEmail: 'daria.kowalski@waw.pl', flag: '🇵🇱',
    state: 'GRACE_PERIOD', amountDueCents: 4900, currency: 'USD', invoiceId: 'in_stripe_4458',
    failedAt: new Date(Date.now() - 6 * 86400_000).toISOString(),
    nextRetryAt: new Date(Date.now() - 1 * 86400_000).toISOString(),
    retryAttempt: 3, maxRetries: 4,
    gracePeriodEndsAt: new Date(Date.now() + 1 * 86400_000).toISOString(),
    suspendedAt: null,
  },
  {
    customerId: 'cus_010', customerName: 'Jana Krüger', customerEmail: 'jana.kruger@berlin.de', flag: '🇩🇪',
    state: 'SUSPENDED', amountDueCents: 4900, currency: 'USD', invoiceId: 'in_stripe_4471',
    failedAt: new Date(Date.now() - 14 * 86400_000).toISOString(),
    nextRetryAt: null, retryAttempt: 4, maxRetries: 4,
    gracePeriodEndsAt: null,
    suspendedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
  },
  {
    customerId: 'cus_007', customerName: 'Grace Okafor', customerEmail: 'grace.okafor@lagos.io', flag: '🇳🇬',
    state: 'REACTIVATED', amountDueCents: 4900, currency: 'USD', invoiceId: 'in_stripe_4480',
    failedAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
    nextRetryAt: null, retryAttempt: 2, maxRetries: 4,
    gracePeriodEndsAt: null,
    suspendedAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
  },
];

const STATE_META: Record<DunningState, { icon: React.ComponentType<{ className?: string }>; color: string; label: string; description: string }> = {
  ACTIVE: { icon: CheckCircle2, color: 'var(--success)', label: 'Active', description: 'Payment successful — no action needed' },
  PAST_DUE: { icon: AlertTriangle, color: 'var(--warning)', label: 'Past due', description: 'Payment failed — Stripe will retry automatically' },
  GRACE_PERIOD: { icon: Clock, color: 'var(--warning)', label: 'Grace period', description: 'Retries exhausted — final grace before suspension' },
  SUSPENDED: { icon: PauseCircle, color: 'var(--destructive)', label: 'Suspended', description: 'License suspended — customer has no access' },
  REACTIVATED: { icon: RefreshCw, color: 'var(--success)', label: 'Reactivated', description: 'Payment succeeded after suspension — license restored' },
};

export function DunningFlowView() {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [entries, setEntries] = useState(MOCK_DUNNING);

  function retryNow(id: string) {
    toast.success('Retry triggered', { description: 'Stripe will attempt the charge immediately' });
  }

  function extendGrace(id: string) {
    setEntries((prev) => prev.map((e) => e.customerId === id ? { ...e, gracePeriodEndsAt: new Date(Date.now() + 7 * 86400_000).toISOString() } : e));
    toast.success('Grace period extended', { description: '+7 days — customer keeps access' });
  }

  function markPaid(id: string) {
    setEntries((prev) => prev.map((e) => e.customerId === id ? { ...e, state: 'REACTIVATED', suspendedAt: null } : e));
    toast.success('Marked as paid', { description: 'License reactivated — no Stripe retry needed' });
  }

  function sendReminder(id: string) {
    toast.success('Reminder sent', { description: 'Customer emailed about the failed payment' });
  }

  const stats = {
    pastDue: entries.filter((e) => e.state === 'PAST_DUE').length,
    grace: entries.filter((e) => e.state === 'GRACE_PERIOD').length,
    suspended: entries.filter((e) => e.state === 'SUSPENDED').length,
    reactivated: entries.filter((e) => e.state === 'REACTIVATED').length,
    totalAtRisk: entries.filter((e) => e.state !== 'ACTIVE' && e.state !== 'REACTIVATED').reduce((sum, e) => sum + e.amountDueCents, 0),
  };

  return (
    <div className="space-y-4">
      {/* State machine diagram */}
      <div className="surface-card p-5">
        <h3 className="font-semibold mb-4 flex items-center gap-2">
          <CreditCard className="size-4" /> Dunning state machine
        </h3>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(['ACTIVE', 'PAST_DUE', 'GRACE_PERIOD', 'SUSPENDED', 'REACTIVATED'] as DunningState[]).map((state, i) => {
            const meta = STATE_META[state];
            const count = entries.filter((e) => e.state === state).length;
            return (
              <div key={state} className="flex items-center gap-2">
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className={cn(
                    'rounded-2xl p-3 border-2 min-w-[110px]',
                    count > 0 ? '' : 'opacity-40 border-transparent'
                  )}
                  style={{ borderColor: count > 0 ? `color-mix(in oklch, ${meta.color} 30%, transparent)` : undefined }}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <meta.icon className="size-3.5" style={{ color: meta.color }} />
                    <span className="font-semibold uppercase">{meta.label}</span>
                  </div>
                  <div className="num-display text-lg" style={{ color: count > 0 ? meta.color : 'var(--muted-foreground)' }}>
                    {count}
                  </div>
                  <div className="text-[9px] text-[var(--muted-foreground)] mt-0.5 leading-tight">{meta.description}</div>
                </motion.div>
                {i < 4 && <span className="text-[var(--muted-foreground)]">→</span>}
              </div>
            );
          })}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[var(--border)]">
          <div className="text-center">
            <div className="num-display text-2xl text-[var(--warning)]">{stats.pastDue}</div>
            <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">Past due</div>
          </div>
          <div className="text-center">
            <div className="num-display text-2xl text-[var(--warning)]">{stats.grace}</div>
            <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">In grace</div>
          </div>
          <div className="text-center">
            <div className="num-display text-2xl text-[var(--destructive)]">{stats.suspended}</div>
            <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">Suspended</div>
          </div>
          <div className="text-center">
            <div className="num-display text-2xl text-[var(--destructive)]">{formatCurrency(stats.totalAtRisk, locale)}</div>
            <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">At risk</div>
          </div>
        </div>
      </div>

      {/* Dunning entries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {entries.map((entry, i) => {
          const meta = STATE_META[entry.state];
          const retryProgress = (entry.retryAttempt / entry.maxRetries) * 100;
          return (
            <motion.div
              key={entry.customerId}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="surface-card p-5"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl">{entry.flag}</span>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{entry.customerName}</div>
                    <div className="text-xs text-[var(--muted-foreground)] truncate">{entry.customerEmail}</div>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="rounded-full text-xs gap-1 shrink-0"
                  style={{ color: meta.color, borderColor: `color-mix(in oklch, ${meta.color} 30%, transparent)` }}
                >
                  <meta.icon className="size-3" /> {meta.label}
                </Badge>
              </div>

              {/* Invoice info */}
              <div className="grid grid-cols-2 gap-3 text-xs mb-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Amount due</div>
                  <div className="num-display text-base">{formatCurrency(entry.amountDueCents, locale)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Invoice</div>
                  <code className="font-mono text-xs">{entry.invoiceId}</code>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Failed</div>
                  <div className="text-xs tnum">{formatDate(entry.failedAt, locale)}</div>
                </div>
                {entry.nextRetryAt && (
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Next retry</div>
                    <div className="text-xs tnum">{formatDateTime(entry.nextRetryAt, locale)}</div>
                  </div>
                )}
                {entry.gracePeriodEndsAt && (
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Grace ends</div>
                    <div className="text-xs tnum text-[var(--warning)]">{formatDate(entry.gracePeriodEndsAt, locale)}</div>
                  </div>
                )}
                {entry.suspendedAt && (
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Suspended</div>
                    <div className="text-xs tnum text-[var(--destructive)]">{formatDate(entry.suspendedAt, locale)}</div>
                  </div>
                )}
              </div>

              {/* Retry progress */}
              {entry.state === 'PAST_DUE' || entry.state === 'GRACE_PERIOD' ? (
                <div className="mb-3">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[var(--muted-foreground)]">Retry attempts</span>
                    <span className="tnum">{entry.retryAttempt} / {entry.maxRetries}</span>
                  </div>
                  <Progress value={retryProgress} className="h-1.5" />
                </div>
              ) : null}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border)]">
                {entry.state === 'PAST_DUE' && (
                  <>
                    <Button size="sm" variant="outline" className="rounded-full gap-2" onClick={() => retryNow(entry.customerId)}>
                      <RefreshCw className="size-3.5" /> Retry now
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full gap-2" onClick={() => sendReminder(entry.customerId)}>
                      <Mail className="size-3.5" /> Remind
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full gap-2" onClick={() => extendGrace(entry.customerId)}>
                      <Clock className="size-3.5" /> Extend grace
                    </Button>
                  </>
                )}
                {entry.state === 'GRACE_PERIOD' && (
                  <>
                    <Button size="sm" variant="outline" className="rounded-full gap-2" onClick={() => retryNow(entry.customerId)}>
                      <RefreshCw className="size-3.5" /> Retry now
                    </Button>
                    <Button size="sm" className="rounded-full gap-2" onClick={() => markPaid(entry.customerId)}>
                      <DollarSign className="size-3.5" /> Mark paid
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full gap-2" onClick={() => extendGrace(entry.customerId)}>
                      <Clock className="size-3.5" /> Extend grace
                    </Button>
                  </>
                )}
                {entry.state === 'SUSPENDED' && (
                  <>
                    <Button size="sm" className="rounded-full gap-2" onClick={() => markPaid(entry.customerId)}>
                      <CheckCircle2 className="size-3.5" /> Mark paid + reactivate
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full gap-2" onClick={() => sendReminder(entry.customerId)}>
                      <Mail className="size-3.5" /> Remind
                    </Button>
                  </>
                )}
                {entry.state === 'REACTIVATED' && (
                  <div className="text-xs text-[var(--success)] flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5" />
                    Payment succeeded after {entry.retryAttempt} retries — license restored
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
