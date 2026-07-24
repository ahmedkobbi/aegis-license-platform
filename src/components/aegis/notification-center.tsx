'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  ShieldAlert,
  KeyRound,
  Wallet,
  UserCog,
  CheckCircle2,
  Filter,
  Check,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { formatRelative } from '@/lib/format';
import { useAuditLogs, useMachines, useAnomalies } from '@/lib/hooks';
import { type AuditLog, type TamperSignal } from '@/lib/mock-data';
import { toastSuccess } from './toast';

type NotificationItem = {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'security' | 'license' | 'wallet' | 'support';
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  time: string;
  read: boolean;
  cta?: { label: string; view: 'machines' | 'licenses' | 'wallet' | 'audit' };
};

export function NotificationCenter() {
  const { data: machinesData } = useMachines();
  const machines = machinesData?.items ?? [];
  const { data: auditData } = useAuditLogs();
  const auditLogs = auditData?.items ?? [];
  const { data: anomalyData } = useAnomalies();
  const tamperSignals = anomalyData?.anomalies ?? [];
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread' | 'critical'>('all');
  const [readSet, setReadSet] = useState<Set<string>>(new Set());

  // Build a notification feed from real mock-data events — this is what
  // a production app would push from the server via WebSocket/SSE.
  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    // High-risk tamper signals → critical security notifications
    for (const s of tamperSignals.filter((sig) => sig.riskScore >= 70).slice(0, 3)) {
      const machine = machines.find((m) => m.id === s.machineId);
      items.push({
        id: `tamper-${s.id}`,
        severity: 'critical',
        category: 'security',
        icon: ShieldAlert,
        title: `Tamper signal: ${s.signalType}`,
        description: `${machine?.name ?? 'Machine'} (${machine?.country}) — risk ${s.riskScore}`,
        time: s.createdAt,
        read: false,
        cta: { label: 'View machine', view: 'machines' },
      });
    }

    // Recent audit log highlights → license + wallet notifications
    for (const log of auditLogs.slice(0, 6)) {
      const isWallet = log.action.startsWith('wallet.');
      const isLicense = log.action.startsWith('license.');
      items.push({
        id: `audit-${log.id}`,
        severity: log.action.includes('revoke') || log.action.includes('wipe') ? 'critical' : 'info',
        category: isWallet ? 'wallet' : isLicense ? 'license' : 'security',
        icon: isWallet ? Wallet : isLicense ? KeyRound : UserCog,
        title: humanizeAction(log.action),
        description: `${log.actor} · ${log.targetLabel}`,
        time: log.createdAt,
        read: readSet.has(`audit-${log.id}`),
        cta: { label: 'View audit', view: 'audit' },
      });
    }

    return items.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
  }, [readSet]);

  const filtered = useMemo(() => {
    if (filter === 'unread') return notifications.filter((n) => !n.read);
    if (filter === 'critical') return notifications.filter((n) => n.severity === 'critical');
    return notifications;
  }, [notifications, filter]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  function markAllRead() {
    setReadSet(new Set(notifications.map((n) => n.id)));
    toastSuccess('All notifications marked as read');
  }

  function markRead(id: string) {
    setReadSet((prev) => new Set([...prev, id]));
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full size-10 hover:bg-[var(--accent)] relative"
          aria-label="Notifications"
        >
          <Bell className="size-5" />
          {unreadCount > 0 && (
            <motion.span
              initial={reducedMotion ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 25 }}
              className="absolute top-1.5 end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--destructive)] text-white text-[10px] font-semibold grid place-items-center tnum ring-2 ring-[var(--surface)]"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[400px] max-w-[calc(100vw-2rem)] p-0 rounded-[24px] overflow-hidden"
        sideOffset={8}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface)]">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-[var(--muted-foreground)]" />
            <span className="font-semibold text-sm">Notifications</span>
            {unreadCount > 0 && (
              <Badge variant="outline" className="rounded-full text-[10px] tnum">
                {unreadCount} new
              </Badge>
            )}
          </div>
          <button
            onClick={markAllRead}
            className="text-xs text-[var(--primary)] hover:underline flex items-center gap-1"
            disabled={unreadCount === 0}
          >
            <Check className="size-3" />
            <span className="hidden sm:inline">Mark all read</span>
          </button>
        </div>

        {/* Filter tabs */}
        <div className="flex items-center gap-1 px-3 py-2 border-b border-[var(--border)] bg-[var(--canvas)]">
          {(['all', 'unread', 'critical'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                'text-xs font-medium px-3 py-1.5 rounded-full capitalize transition-colors',
                filter === f
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)]/60'
              )}
            >
              {f}
              {f === 'unread' && unreadCount > 0 && (
                <span className="ms-1.5 tnum">({unreadCount})</span>
              )}
            </button>
          ))}
          <div className="flex-1" />
          <Filter className="size-3.5 text-[var(--muted-foreground)]" />
        </div>

        {/* Feed */}
        <ScrollArea className="max-h-[420px]">
          <ul className="divide-y divide-[var(--border)]">
            <AnimatePresence initial={false}>
              {filtered.map((n, i) => (
                <motion.li
                  key={n.id}
                  initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.3) }}
                  onClick={() => markRead(n.id)}
                  className={cn(
                    'px-4 py-3 cursor-pointer hover:bg-[var(--accent)]/40 transition-colors flex gap-3',
                    !n.read && 'bg-[color-mix(in_oklch,var(--primary)_3%,transparent)]'
                  )}
                >
                  {/* Severity icon */}
                  <div
                    className={cn(
                      'size-9 rounded-2xl grid place-items-center shrink-0',
                      n.severity === 'critical' && 'bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)]',
                      n.severity === 'warning' && 'bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[var(--warning)]',
                      n.severity === 'info' && 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                    )}
                  >
                    <n.icon className="size-4" />
                  </div>

                  {/* Body */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate flex items-center gap-1.5">
                          {!n.read && (
                            <span className="size-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                          )}
                          {n.title}
                        </div>
                        <div className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">
                          {n.description}
                        </div>
                      </div>
                      <span className="text-[10px] text-[var(--muted-foreground)] tnum shrink-0">
                        {formatRelative(n.time, locale)}
                      </span>
                    </div>
                    {n.cta && (
                      <button
                        className="text-[11px] text-[var(--primary)] hover:underline mt-1.5 font-medium"
                        onClick={(e) => {
                          e.stopPropagation();
                          markRead(n.id);
                          // Navigation would go here via useAppStore().setView(n.cta?.view)
                          toastSuccess(`Opening ${n.cta?.view}…`);
                          setOpen(false);
                        }}
                      >
                        {n.cta.label} →
                      </button>
                    )}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          {filtered.length === 0 && (
            <div className="py-10 text-center text-sm text-[var(--muted-foreground)]">
              <CheckCircle2 className="size-8 mx-auto mb-2 opacity-50" />
              {filter === 'unread' && 'No unread notifications'}
              {filter === 'critical' && 'No critical alerts — all clear'}
              {filter === 'all' && 'No notifications'}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--canvas)] text-center">
          <button
            className="text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            onClick={() => {
              setOpen(false);
              toastSuccess('Opening full activity feed…');
            }}
          >
            View all activity in audit log →
          </button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function humanizeAction(action: string): string {
  const map: Record<string, string> = {
    'license.issue': 'License issued',
    'license.revoke': 'License revoked',
    'license.suspend': 'License suspended',
    'license.extend': 'License extended',
    'machine.lock': 'Machine locked',
    'machine.wipe': 'Machine wiped',
    'wallet.credit': 'Wallet credited',
    'apikey.create': 'API key created',
    'customer.impersonate': 'Customer impersonation',
    'policy.update': 'Policy updated',
    'webhook.create': 'Webhook created',
    'ticket.resolve': 'Ticket resolved',
  };
  return map[action] ?? action;
}
