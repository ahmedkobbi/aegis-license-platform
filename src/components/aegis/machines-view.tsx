'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Search,
  Eye,
  Lock,
  Unlock,
  Eraser,
  Bell,
  ShieldAlert,
  ChevronRight,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAppStore } from '@/stores/app-store';
import {
  machines,
  licenses,
  customers,
  commandsForMachine,
  tamperSignalsForMachine,
  type Machine,
  type MachineLockState,
} from '@/lib/mock-data';
import { MachineLockBadge, CommandStatusBadge, CommandTypeIcon } from './status-badges';
import { formatDateTime, formatRelative, maskKey, truncateMiddle } from '@/lib/format';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LockWipeDialog } from './lock-wipe-dialog';
import { DestructiveConfirmDialog } from './destructive-confirm-dialog';
import { toastSuccess, toastWarning, toastError } from './toast';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export function MachinesView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [query, setQuery] = useState('');
  const [lockFilter, setLockFilter] = useState<'ALL' | MachineLockState>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lockDialog, setLockDialog] = useState<{ machineId: string; type: 'LOCK' | 'WIPE_LICENSE' } | null>(null);
  const [wipeDialog, setWipeDialog] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return machines.filter((m) => {
      if (lockFilter !== 'ALL' && m.lockState !== lockFilter) return false;
      if (query) {
        const license = licenses.find((l) => l.id === m.licenseId);
        const customer = license ? customers.find((c) => c.id === license.customerId) : null;
        const haystack = `${m.name} ${m.os} ${m.fingerprint} ${customer?.email ?? ''} ${customer?.name ?? ''}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    });
  }, [query, lockFilter]);

  const selected = selectedId ? machines.find((m) => m.id === selectedId) : null;
  const wipeMachine = wipeDialog ? machines.find((m) => m.id === wipeDialog) ?? null : null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${t('common.search')} ${t('common.machine').toLowerCase()}…`}
            className="h-10 rounded-full bg-[var(--accent)]/60 border-transparent ps-10"
          />
        </div>
        <Select value={lockFilter} onValueChange={(v) => setLockFilter(v as 'ALL' | MachineLockState)}>
          <SelectTrigger className="w-[160px] h-10 rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-2xl">
            <SelectItem value="ALL">{t('common.all')}</SelectItem>
            <SelectItem value="NORMAL">{t('status.normal')}</SelectItem>
            <SelectItem value="WARNED">{t('status.warned')}</SelectItem>
            <SelectItem value="LOCKED">{t('status.locked')}</SelectItem>
            <SelectItem value="WIPED">{t('status.wiped')}</SelectItem>
          </SelectContent>
        </Select>
        <div className="text-xs text-[var(--muted-foreground)] tnum">
          {t('machines.count', { count: filtered.length })}
        </div>
      </div>

      {/* Machine grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((machine, i) => (
          <MachineCard
            key={machine.id}
            machine={machine}
            index={i}
            onView={() => setSelectedId(machine.id)}
            onLock={() => setLockDialog({ machineId: machine.id, type: 'LOCK' })}
            onWipe={() => setWipeDialog(machine.id)}
            onUnlock={() => toast.success('Unlock issued (demo)', { description: machine.name })}
          />
        ))}
      </div>

      {/* Detail drawer */}
      <Sheet open={!!selectedId} onOpenChange={(o) => !o && setSelectedId(null)}>
        <SheetContent side="right" className="w-full sm:max-w-2xl p-0 bg-[var(--canvas)] border-s border-[var(--border)]">
          {selected && (
            <MachineDetail
              machine={selected}
              onLock={() => setLockDialog({ machineId: selected.id, type: 'LOCK' })}
              onWipe={() => setWipeDialog(selected.id)}
              onUnlock={() => toast.success('Unlock issued (demo)', { description: selected.name })}
              onHeartbeat={() => toast.info('Force heartbeat (demo)', { description: selected.name })}
            />
          )}
        </SheetContent>
      </Sheet>

      <LockWipeDialog
        open={!!lockDialog}
        onOpenChange={(o) => !o && setLockDialog(null)}
        machineId={lockDialog?.machineId ?? null}
        type={lockDialog?.type ?? 'LOCK'}
      />

      {/* Type-to-confirm WIPE — the highest-liability action gets extra friction */}
      <DestructiveConfirmDialog
        open={!!wipeDialog}
        onOpenChange={(o) => !o && setWipeDialog(null)}
        title={t('machines.wipe.title')}
        description={t('machines.wipe.subtitle')}
        confirmPhrase={wipeMachine?.name ?? ''}
        confirmPhraseLabel="(the machine name)"
        confirmLabel={t('machines.wipe.confirm')}
        severity="wipe"
        scope={{
          willDelete: ['Local license certificate', 'Cached access + refresh tokens', 'Local license config'],
          wontTouch: ['User documents', 'Other applications', 'OS-level changes'],
        }}
        onConfirm={async () => {
          // Call the real API: POST /api/v1/admin/machines/:machineId/commands
          const res = await fetch(`/api/v1/admin/machines/${wipeMachine?.id}/commands`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
            body: JSON.stringify({ type: 'WIPE_LICENSE', reason: 'admin_confirmed_via_type_to_confirm', requiresDualControl: true }),
          });
          if (res.ok) {
            toastWarning('WIPE_LICENSE issued', {
              description: `${wipeMachine?.name} — awaiting dual-control approval`,
            });
          } else {
            const err = await res.json().catch(() => ({}));
            toastError('Failed to issue WIPE', { description: err.error?.message ?? `HTTP ${res.status}` });
          }
        }}
      />
    </div>
  );
}

function MachineCard({
  machine,
  index,
  onView,
  onLock,
  onWipe,
  onUnlock,
}: {
  machine: Machine;
  index: number;
  onView: () => void;
  onLock: () => void;
  onWipe: () => void;
  onUnlock: () => void;
}) {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const license = licenses.find((l) => l.id === machine.licenseId);
  const customer = license ? customers.find((c) => c.id === license.customerId) : null;
  const signals = tamperSignalsForMachine(machine.id);
  const highRisk = signals.some((s) => s.riskScore >= 70);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03, type: 'spring', stiffness: 320, damping: 28 }}
      className={cn(
        'surface-card p-5 flex flex-col gap-3',
        machine.lockState === 'WIPED' && 'border border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]',
        machine.lockState === 'LOCKED' && 'border border-[color-mix(in_oklch,var(--warning)_30%,transparent)]'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-2xl">{machine.countryFlag}</span>
          <div className="min-w-0">
            <div className="font-semibold truncate">{machine.name}</div>
            <div className="text-xs text-[var(--muted-foreground)] truncate">{machine.os} · v{machine.appVersion}</div>
          </div>
        </div>
        <MachineLockBadge state={machine.lockState} />
      </div>

      <div className="text-xs font-mono text-[var(--muted-foreground)] bg-[var(--muted)]/50 rounded-xl p-2 truncate">
        {maskKey(machine.fingerprint, 16)}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--muted-foreground)]">
          {customer?.name ?? customer?.email ?? '—'}
        </span>
        <span className="text-[var(--muted-foreground)] tnum">
          {formatRelative(machine.lastSeenAt, locale)}
        </span>
      </div>

      {signals.length > 0 && (
        <div className="flex items-center gap-2 text-xs">
          <ShieldAlert className={cn('size-3.5', highRisk ? 'text-[var(--destructive)]' : 'text-[var(--warning)]')} />
          <span className={highRisk ? 'text-[var(--destructive)]' : 'text-[var(--warning)]'}>
            {signals.length} tamper signal{signals.length !== 1 ? 's' : ''}
          </span>
          <span className="text-[var(--muted-foreground)]">· max risk {Math.max(...signals.map((s) => s.riskScore))}</span>
        </div>
      )}

      <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
        <Button variant="ghost" size="sm" className="rounded-full gap-2 flex-1" onClick={onView}>
          <Eye className="size-3.5" /> {t('common.view')}
        </Button>
        {(machine.lockState === 'NORMAL' || machine.lockState === 'WARNED') && (
          <Button variant="outline" size="sm" className="rounded-full gap-2 text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_40%,transparent)]" onClick={onLock}>
            <Lock className="size-3.5" /> {t('machines.escalation.lock')}
          </Button>
        )}
        {machine.lockState === 'LOCKED' && (
          <Button variant="outline" size="sm" className="rounded-full gap-2 text-[var(--success)] border-[color-mix(in_oklch,var(--success)_40%,transparent)]" onClick={onUnlock}>
            <Unlock className="size-3.5" /> {t('machines.unlock')}
          </Button>
        )}
        {machine.lockState !== 'WIPED' && (
          <Button variant="ghost" size="sm" className="rounded-full size-8 p-0 text-[var(--destructive)]" onClick={onWipe} aria-label="Wipe">
            <Eraser className="size-3.5" />
          </Button>
        )}
      </div>
    </motion.div>
  );
}

function MachineDetail({
  machine,
  onLock,
  onWipe,
  onUnlock,
  onHeartbeat,
}: {
  machine: Machine;
  onLock: () => void;
  onWipe: () => void;
  onUnlock: () => void;
  onHeartbeat: () => void;
}) {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const license = licenses.find((l) => l.id === machine.licenseId);
  const customer = license ? customers.find((c) => c.id === license.customerId) : null;
  const commands = commandsForMachine(machine.id);
  const signals = tamperSignalsForMachine(machine.id);

  return (
    <div className="h-full flex flex-col">
      <SheetHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{machine.countryFlag}</span>
            <div>
              <SheetTitle className="font-display font-bold text-xl">{machine.name}</SheetTitle>
              <SheetDescription>{machine.os} · v{machine.appVersion}</SheetDescription>
            </div>
          </div>
          <MachineLockBadge state={machine.lockState} />
        </div>
        <div className="font-mono text-xs text-[var(--muted-foreground)] bg-[var(--muted)]/50 rounded-xl p-2 break-all mt-3">
          {machine.fingerprint}
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto scroll-soft px-6 py-5 space-y-6">
        {/* Escalation ladder — visualizes the flag → warn → lock → wipe progression */}
        <section>
          <h3 className="font-semibold mb-3 flex items-center gap-2">
            <ShieldAlert className="size-4 text-[var(--warning)]" />
            {t('machines.escalation.ladder')}
          </h3>
          <EscalationLadder currentState={machine.lockState} signals={signals} />
        </section>

        {/* Meta */}
        <section className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">{t('common.customer')}</div>
            <div className="text-sm">{customer?.name ?? customer?.email ?? '—'}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">{t('common.key')}</div>
            <div className="text-sm font-mono">{license?.key ?? '—'}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">{t('common.activated')}</div>
            <div className="text-sm tnum">{formatDateTime(machine.activatedAt, locale)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">{t('common.lastSeen')}</div>
            <div className="text-sm tnum">{formatDateTime(machine.lastSeenAt, locale)}</div>
          </div>
        </section>

        {/* Tamper signals */}
        <section>
          <h3 className="font-semibold mb-3">{t('machines.detail.tamperSignals')}</h3>
          {signals.length === 0 ? (
            <div className="text-sm text-[var(--muted-foreground)] py-3 text-center">{t('common.empty')}</div>
          ) : (
            <ul className="space-y-2">
              {signals.map((s, i) => {
                const severity = s.riskScore >= 80 ? 'high' : s.riskScore >= 50 ? 'medium' : 'low';
                return (
                  <motion.li
                    key={s.id}
                    initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl p-3',
                      severity === 'high' && 'severity-wipe',
                      severity === 'medium' && 'severity-lock',
                      severity === 'low' && 'bg-[var(--muted)]/50'
                    )}
                  >
                    <code className="text-xs font-mono flex-1">{s.signalType}</code>
                    <span className="text-xs text-[var(--muted-foreground)] tnum">{formatRelative(s.createdAt, locale)}</span>
                    <span className="num-display text-lg">{s.riskScore}</span>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Command history */}
        <section>
          <h3 className="font-semibold mb-3">{t('machines.detail.commandHistory')}</h3>
          {commands.length === 0 ? (
            <div className="text-sm text-[var(--muted-foreground)] py-3 text-center">{t('common.empty')}</div>
          ) : (
            <ul className="space-y-2">
              {commands.map((c) => (
                <li key={c.id} className="rounded-2xl p-3 bg-[var(--muted)]/50">
                  <div className="flex items-center gap-2 mb-1">
                    <CommandTypeIcon type={c.type} />
                    <code className="text-sm font-mono">{c.type}</code>
                    <div className="flex-1" />
                    <CommandStatusBadge status={c.status} />
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)]">{c.reason}</div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-1">
                    {c.issuedBy} · {formatDateTime(c.issuedAt, locale)}
                    {c.requiresDualControl && (
                      <Badge variant="outline" className="ms-2 rounded-full text-[10px]">dual control</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Footer actions */}
      <div className="border-t border-[var(--border)] px-6 py-4 flex flex-wrap items-center gap-2 bg-[var(--surface)]">
        <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={onHeartbeat}>
          <Bell className="size-3.5" /> {t('machines.forceHeartbeat')}
        </Button>
        {machine.lockState === 'LOCKED' ? (
          <Button variant="outline" size="sm" className="rounded-full gap-2 text-[var(--success)] border-[color-mix(in_oklch,var(--success)_40%,transparent)]" onClick={onUnlock}>
            <Unlock className="size-3.5" /> {t('machines.unlock')}
          </Button>
        ) : (
          <Button variant="outline" size="sm" className="rounded-full gap-2 text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_40%,transparent)]" onClick={onLock}>
            <Lock className="size-3.5" /> {t('machines.escalation.lock')}
          </Button>
        )}
        <div className="flex-1" />
        {machine.lockState !== 'WIPED' && (
          <Button variant="destructive" size="sm" className="rounded-full gap-2" onClick={onWipe}>
            <Eraser className="size-3.5" /> {t('machines.escalation.wipe')}
          </Button>
        )}
      </div>
    </div>
  );
}

function EscalationLadder({
  currentState,
  signals,
}: {
  currentState: MachineLockState;
  signals: { signalType: string; riskScore: number }[];
}) {
  const { t } = useLocale();
  const steps: { key: MachineLockState; label: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
    { key: 'NORMAL', label: t('machines.escalation.flag'), icon: Bell, color: 'var(--info)' },
    { key: 'WARNED', label: t('machines.escalation.warn'), icon: ShieldAlert, color: 'var(--warning)' },
    { key: 'LOCKED', label: t('machines.escalation.lock'), icon: Lock, color: 'var(--warning)' },
    { key: 'WIPED', label: t('machines.escalation.wipe'), icon: Eraser, color: 'var(--destructive)' },
  ];
  const currentIndex = steps.findIndex((s) => s.key === currentState);

  return (
    <div className="flex items-center gap-1">
      {steps.map((step, i) => {
        const reached = i <= currentIndex;
        const isCurrent = i === currentIndex;
        return (
          <div key={step.key} className="flex-1 flex flex-col items-center gap-2">
            <div className="flex items-center w-full">
              {i > 0 && (
                <div
                  className={cn(
                    'flex-1 h-1 rounded-full',
                    reached ? '' : 'bg-[var(--muted)]'
                  )}
                  style={reached ? { background: step.color } : undefined}
                />
              )}
              <div
                className={cn(
                  'size-9 rounded-full grid place-items-center border-2 transition-colors',
                  reached ? 'text-white' : 'text-[var(--muted-foreground)] bg-[var(--muted)] border-transparent'
                )}
                style={reached ? { background: step.color, borderColor: step.color } : undefined}
              >
                <step.icon className="size-4" />
              </div>
              {i < steps.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-1 rounded-full',
                    i < currentIndex ? '' : 'bg-[var(--muted)]'
                  )}
                  style={i < currentIndex ? { background: step.color } : undefined}
                />
              )}
            </div>
            <div className={cn('text-[10px] font-medium text-center', isCurrent ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]')}>
              {step.label}
            </div>
          </div>
        );
      })}
    </div>
  );
}
