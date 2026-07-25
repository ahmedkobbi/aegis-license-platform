'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Inbox,
  Zap,
  Loader2,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  useWebhookDeliveries,
  useEnqueueWebhookDelivery,
  type WebhookDeliveryRow,
  type WebhookDeliveryStats,
} from '@/lib/hooks';

/**
 * Webhook delivery log — per master spec §8.11:
 *   "Webhook reliability: signed payloads, exponential-backoff retries,
 *    and a dead-letter queue with a manual-replay button in the admin UI."
 *
 * Shows every delivery attempt for every outbound webhook, with HTTP status,
 * attempts count, next-retry time, and a manual replay button.
 * Permanently-failed deliveries (max retries exceeded) land in the DLQ.
 *
 * DATA: pulls from /api/v1/webhooks/deliveries (auto-refreshes every 10s).
 * The stats panel shows live counts: PENDING / DELIVERED / RETRYING / FAILED / DEAD.
 */

export function WebhookDeliveryLog() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [tab, setTab] = useState<'all' | 'retrying' | 'dead'>('all');

  // Filter by tab — map UI tabs to API status filters.
  const statusFilter =
    tab === 'retrying' ? 'RETRYING' :
    tab === 'dead' ? 'DEAD' :
    undefined;

  const { data, isLoading, refetch, isFetching } = useWebhookDeliveries({
    status: statusFilter,
    limit: 50,
  });

  const deliveries = data?.deliveries ?? [];
  const stats: WebhookDeliveryStats = data?.stats ?? {
    pending: 0, inFlight: 0, delivered: 0, retrying: 0, failed: 0, dead: 0, total: 0,
  };

  return (
    <div className="space-y-4">
      {/* Stats — live from the server */}
      <div className="grid grid-cols-3 gap-3">
        <StatTile label="Delivered" value={stats.delivered} icon={CheckCircle2} accent="success" />
        <StatTile label="Retrying" value={stats.retrying + stats.pending + stats.inFlight} icon={Clock} accent="warning" />
        <StatTile label="Dead-lettered" value={stats.dead + stats.failed} icon={Inbox} accent="destructive" />
      </div>

      <div className="flex items-center justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'retrying' | 'dead')}>
          <TabsList className="bg-[var(--surface)] p-1.5 rounded-2xl h-auto flex gap-1">
            <TabsTrigger value="all" className="rounded-xl">All ({stats.total})</TabsTrigger>
            <TabsTrigger value="retrying" className="rounded-xl">Retrying ({stats.retrying + stats.pending})</TabsTrigger>
            <TabsTrigger value="dead" className="rounded-xl">Dead-letter ({stats.dead + stats.failed})</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full gap-2"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          {isFetching ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="surface-card p-8 text-center text-[var(--muted-foreground)]">
          <Loader2 className="size-5 animate-spin mx-auto mb-2" />
          Loading deliveries…
        </div>
      ) : deliveries.length === 0 ? (
        <div className="surface-card p-8 text-center text-[var(--muted-foreground)]">
          No deliveries {tab !== 'all' ? `with status "${tab}"` : 'yet'}.
          {tab === 'all' && ' Enqueue a test delivery from the Webhook Simulator.'}
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto scroll-soft">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                  <th className="text-start font-medium px-4 py-3">Time</th>
                  <th className="text-start font-medium px-4 py-3">Event</th>
                  <th className="text-start font-medium px-4 py-3">Status</th>
                  <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">Attempts</th>
                  <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">HTTP</th>
                  <th className="text-start font-medium px-4 py-3 hidden xl:table-cell">Error</th>
                  <th className="text-end font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((d, i) => (
                  <DeliveryRow
                    key={d.id}
                    delivery={d}
                    locale={locale}
                    index={i}
                    reducedMotion={reducedMotion}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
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
          accent === 'success' && 'bg-[var(--success)]/15 text-[var(--success)]',
          accent === 'warning' && 'bg-[var(--warning)]/15 text-[var(--warning)]',
          accent === 'destructive' && 'bg-[var(--destructive)]/15 text-[var(--destructive)]',
        )}
      >
        <Icon className="size-5" />
      </div>
      <div>
        <div className="text-2xl font-semibold num-display">{value}</div>
        <div className="text-xs text-[var(--muted-foreground)]">{label}</div>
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
  delivery: WebhookDeliveryRow;
  locale: string;
  index: number;
  reducedMotion: boolean;
}) {
  return (
    <motion.tr
      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.02, 0.3) }}
      className="border-t border-[var(--border)] hover:bg-[var(--muted)]/30 transition-colors"
    >
      <td className="px-4 py-3 text-[var(--muted-foreground)] tnum text-xs whitespace-nowrap">
        {formatDateTime(delivery.createdAt, locale as any)}
      </td>
      <td className="px-4 py-3">
        <code className="text-xs font-mono">{delivery.event}</code>
      </td>
      <td className="px-4 py-3">
        <DeliveryStatusBadge status={delivery.status} />
      </td>
      <td className="px-4 py-3 hidden lg:table-cell tnum text-xs">
        {delivery.attempts} / {delivery.maxAttempts}
        {delivery.nextAttemptAt && delivery.status === 'RETRYING' && (
          <div className="text-[10px] text-[var(--muted-foreground)]">
            next: {formatDateTime(delivery.nextAttemptAt, locale as any)}
          </div>
        )}
      </td>
      <td className="px-4 py-3 hidden lg:table-cell">
        {delivery.lastResponseCode ? (
          <Badge
            variant="outline"
            className={cn(
              'rounded-full font-mono text-xs',
              delivery.lastResponseCode >= 200 && delivery.lastResponseCode < 300 && 'text-[var(--success)]',
              delivery.lastResponseCode >= 400 && delivery.lastResponseCode < 500 && 'text-[var(--destructive)]',
              delivery.lastResponseCode >= 500 && 'text-[var(--warning)]',
            )}
          >
            {delivery.lastResponseCode}
          </Badge>
        ) : (
          <span className="text-[var(--muted-foreground)] text-xs">—</span>
        )}
      </td>
      <td className="px-4 py-3 hidden xl:table-cell text-xs text-[var(--muted-foreground)] max-w-[200px] truncate">
        {delivery.lastError ?? '—'}
      </td>
      <td className="px-4 py-3 text-end">
        {(delivery.status === 'DEAD' || delivery.status === 'FAILED') && (
          <ReplayButton delivery={delivery} />
        )}
      </td>
    </motion.tr>
  );
}

function ReplayButton({ delivery }: { delivery: WebhookDeliveryRow }) {
  const enqueue = useEnqueueWebhookDelivery();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="rounded-full gap-1.5 text-xs"
      disabled={enqueue.isPending}
      onClick={() => {
        enqueue.mutate({
          endpointId: delivery.endpointId,
          event: delivery.event,
          payload: { replayedFrom: delivery.id, replayedAt: new Date().toISOString() },
        });
      }}
    >
      {enqueue.isPending ? (
        <Loader2 className="size-3 animate-spin" />
      ) : (
        <Zap className="size-3" />
      )}
      Replay
    </Button>
  );
}

function DeliveryStatusBadge({ status }: { status: WebhookDeliveryRow['status'] }) {
  const config: Record<string, { color: string; icon: React.ComponentType<{ className?: string }> }> = {
    DELIVERED: { color: 'text-[var(--success)] border-[var(--success)]/30 bg-[var(--success)]/5', icon: CheckCircle2 },
    RETRYING: { color: 'text-[var(--warning)] border-[var(--warning)]/30 bg-[var(--warning)]/5', icon: Clock },
    PENDING: { color: 'text-[var(--info)] border-[var(--info)]/30 bg-[var(--info)]/5', icon: Clock },
    IN_FLIGHT: { color: 'text-[var(--info)] border-[var(--info)]/30 bg-[var(--info)]/5', icon: Loader2 },
    FAILED: { color: 'text-[var(--destructive)] border-[var(--destructive)]/30 bg-[var(--destructive)]/5', icon: XCircle },
    DEAD: { color: 'text-[var(--destructive)] border-[var(--destructive)]/30 bg-[var(--destructive)]/5', icon: AlertTriangle },
  };
  const { color, icon: Icon } = config[status] ?? config.PENDING;
  return (
    <Badge variant="outline" className={cn('rounded-full gap-1 text-[10px] uppercase tracking-wider', color)}>
      <Icon className={cn('size-3', status === 'IN_FLIGHT' && 'animate-spin')} />
      {status.replace('_', ' ')}
    </Badge>
  );
}
