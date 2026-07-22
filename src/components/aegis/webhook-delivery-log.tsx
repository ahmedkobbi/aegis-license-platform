'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  RefreshCw,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Inbox,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Webhook delivery log — per master spec §8.11:
 *   "Webhook reliability: signed payloads, exponential-backoff retries,
 *    and a dead-letter queue with a manual-replay button in the admin UI."
 *
 * Shows every delivery attempt for every outbound webhook, with HTTP status,
 * latency, attempts count, next-retry time, and a manual replay button.
 * Permanently-failed deliveries (max retries exceeded) land in the DLQ.
 */

interface DeliveryAttempt {
  id: string;
  endpointUrl: string;
  event: string;
  payload: Record<string, unknown>;
  status: 'success' | 'failed' | 'pending' | 'dead_letter';
  httpStatus: number | null;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  deliveredAt: string;
  latencyMs: number | null;
  responseBody: string | null;
}

const MOCK_DELIVERIES: DeliveryAttempt[] = [
  { id: 'wh_del_001', endpointUrl: 'https://hooks.atlas-app.io/aegis', event: 'license.created', payload: { licenseId: 'lic_001', key: 'AEGIS-7K2P-…' }, status: 'success', httpStatus: 200, attempts: 1, maxAttempts: 5, nextRetryAt: null, deliveredAt: new Date(Date.now() - 5 * 60_000).toISOString(), latencyMs: 142, responseBody: null },
  { id: 'wh_del_002', endpointUrl: 'https://hooks.atlas-app.io/aegis', event: 'machine.activated', payload: { machineId: 'mch_002', fingerprint: 'sha256:3b7d…' }, status: 'success', httpStatus: 200, attempts: 1, maxAttempts: 5, nextRetryAt: null, deliveredAt: new Date(Date.now() - 12 * 60_000).toISOString(), latencyMs: 89, responseBody: null },
  { id: 'wh_del_003', endpointUrl: 'https://crm.lecafe.fr/webhooks/aegis', event: 'license.created', payload: { licenseId: 'lic_006' }, status: 'failed', httpStatus: 503, attempts: 3, maxAttempts: 5, nextRetryAt: new Date(Date.now() + 2 * 60_000).toISOString(), deliveredAt: new Date(Date.now() - 8 * 60_000).toISOString(), latencyMs: 5012, responseBody: 'Service Unavailable' },
  { id: 'wh_del_004', endpointUrl: 'https://hooks.atlas-app.io/aegis', event: 'license.revoked', payload: { licenseId: 'lic_013' }, status: 'pending', httpStatus: null, attempts: 0, maxAttempts: 5, nextRetryAt: new Date(Date.now() + 30_000).toISOString(), deliveredAt: new Date().toISOString(), latencyMs: null, responseBody: null },
  { id: 'wh_del_005', endpointUrl: 'https://internal.billing-relay.aegis-demo.io/v1', event: 'wallet.credited', payload: { walletId: 'wal_008', amountCents: 62000 }, status: 'dead_letter', httpStatus: 500, attempts: 5, maxAttempts: 5, nextRetryAt: null, deliveredAt: new Date(Date.now() - 2 * 3600_000).toISOString(), latencyMs: 30_000, responseBody: 'Internal Server Error: connection refused' },
  { id: 'wh_del_006', endpointUrl: 'https://crm.lecafe.fr/webhooks/aegis', event: 'wallet.credited', payload: { walletId: 'wal_002' }, status: 'failed', httpStatus: 0, attempts: 2, maxAttempts: 5, nextRetryAt: new Date(Date.now() + 4 * 60_000).toISOString(), deliveredAt: new Date(Date.now() - 3 * 60_000).toISOString(), latencyMs: 10_000, responseBody: 'ETIMEDOUT' },
];

export function WebhookDeliveryLog() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [tab, setTab] = useState<'all' | 'failed' | 'dead_letter'>('all');

  const filtered = MOCK_DELIVERIES.filter((d) => {
    if (tab === 'failed') return d.status === 'failed' || d.status === 'pending';
    if (tab === 'dead_letter') return d.status === 'dead_letter';
    return true;
  });

  const stats = {
    success: MOCK_DELIVERIES.filter((d) => d.status === 'success').length,
    failed: MOCK_DELIVERIES.filter((d) => d.status === 'failed' || d.status === 'pending').length,
    dead: MOCK_DELIVERIES.filter((d) => d.status === 'dead_letter').length,
  };

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <StatTile label="Delivered" value={stats.success} icon={CheckCircle2} accent="success" />
        <StatTile label="Retrying" value={stats.failed} icon={Clock} accent="warning" />
        <StatTile label="Dead-lettered" value={stats.dead} icon={Inbox} accent="destructive" />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'failed' | 'dead_letter')}>
        <TabsList className="bg-[var(--surface)] p-1.5 rounded-2xl h-auto flex gap-1">
          <TabsTrigger value="all" className="rounded-xl">All ({MOCK_DELIVERIES.length})</TabsTrigger>
          <TabsTrigger value="failed" className="rounded-xl">Retrying ({stats.failed})</TabsTrigger>
          <TabsTrigger value="dead_letter" className="rounded-xl">Dead-letter ({stats.dead})</TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="mt-4">
          <div className="surface-card overflow-hidden">
            <div className="overflow-x-auto scroll-soft">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                    <th className="text-start font-medium px-4 py-3">Time</th>
                    <th className="text-start font-medium px-4 py-3">Event</th>
                    <th className="text-start font-medium px-4 py-3 hidden md:table-cell">Endpoint</th>
                    <th className="text-start font-medium px-4 py-3">Status</th>
                    <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">Attempts</th>
                    <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">Latency</th>
                    <th className="text-end font-medium px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d, i) => (
                    <DeliveryRow key={d.id} delivery={d} locale={locale} index={i} reducedMotion={reducedMotion} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'success' | 'warning' | 'destructive';
}) {
  return (
    <div className="surface-card p-4 flex items-center gap-3">
      <div
        className={cn(
          'size-10 rounded-2xl grid place-items-center',
          accent === 'success' && 'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]',
          accent === 'warning' && 'bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[var(--warning)]',
          accent === 'destructive' && 'bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)]'
        )}
      >
        <Icon className="size-5" />
      </div>
      <div>
        <div className="num-display text-2xl leading-none">{value}</div>
        <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">{label}</div>
      </div>
    </div>
  );
}

function DeliveryRow({
  delivery,
  locale,
  index,
  reducedMotion,
}: {
  delivery: DeliveryAttempt;
  locale: string;
  index: number;
  reducedMotion: boolean;
}) {
  return (
    <motion.tr
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.02, 0.3) }}
      className="border-t border-[var(--border)] hover:bg-[var(--accent)]/40"
    >
      <td className="px-4 py-3 tnum text-[var(--muted-foreground)] text-xs">
        {formatDateTime(delivery.deliveredAt, locale)}
      </td>
      <td className="px-4 py-3">
        <code className="text-xs font-mono bg-[var(--accent)] text-[var(--accent-foreground)] px-1.5 py-0.5 rounded-md">
          {delivery.event}
        </code>
      </td>
      <td className="px-4 py-3 hidden md:table-cell font-mono text-xs text-[var(--muted-foreground)] truncate max-w-[200px]">
        {delivery.endpointUrl}
      </td>
      <td className="px-4 py-3">
        <DeliveryStatusBadge delivery={delivery} />
      </td>
      <td className="px-4 py-3 hidden lg:table-cell tnum">
        <span className="text-xs">
          {delivery.attempts}/{delivery.maxAttempts}
        </span>
      </td>
      <td className="px-4 py-3 hidden lg:table-cell tnum text-xs text-[var(--muted-foreground)]">
        {delivery.latencyMs ? `${delivery.latencyMs}ms` : '—'}
      </td>
      <td className="px-4 py-3 text-end">
        <div className="inline-flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-full"
            onClick={() => toast.success('Replay queued', { description: `${delivery.event} → ${delivery.endpointUrl.slice(0, 40)}…` })}
            aria-label="Replay"
            disabled={delivery.status === 'success'}
          >
            <RefreshCw className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-full text-[var(--destructive)]"
            onClick={() => toast.error('Moved to DLQ (demo)')}
            aria-label="Move to dead letter"
            disabled={delivery.status === 'dead_letter'}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </td>
    </motion.tr>
  );
}

function DeliveryStatusBadge({ delivery }: { delivery: DeliveryAttempt }) {
  switch (delivery.status) {
    case 'success':
      return (
        <Badge variant="outline" className="rounded-full gap-1 text-[var(--success)] border-[color-mix(in_oklch,var(--success)_30%,transparent)]">
          <CheckCircle2 className="size-3" /> {delivery.httpStatus} OK
        </Badge>
      );
    case 'failed':
      return (
        <Badge variant="outline" className="rounded-full gap-1 text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_30%,transparent)]">
          <AlertTriangle className="size-3" /> {delivery.httpStatus ?? 'ERR'} · retrying
        </Badge>
      );
    case 'pending':
      return (
        <Badge variant="outline" className="rounded-full gap-1 text-[var(--muted-foreground)]">
          <Clock className="size-3" /> queued
        </Badge>
      );
    case 'dead_letter':
      return (
        <Badge variant="outline" className="rounded-full gap-1 text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]">
          <XCircle className="size-3" /> dead-lettered
        </Badge>
      );
  }
}
