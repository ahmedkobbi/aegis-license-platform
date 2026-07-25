'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, Lock, ShieldCheck, Calendar } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAuditLogs, useAuditExport } from '@/lib/hooks';
import { type AuditLog } from '@/lib/types';
import type { Locale } from '@/lib/i18n';
import { formatDateTime, truncateMiddle } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type DateRangePreset = 'all' | 'today' | '7d' | '30d' | '90d';

export function AuditView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [actorFilter, setActorFilter] = useState('ALL');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);

  // Distinct actor/action options — populated from a single unfiltered fetch
  // (cached by TanStack Query, so this only hits the network once every 30s).
  const { data: dropdownData } = useAuditLogs({ page: 1, limit: 100 });
  const dropdownItems: AuditLog[] = (dropdownData?.items ?? []) as AuditLog[];
  const actors = useMemo<string[]>(
    () => Array.from(new Set(dropdownItems.map((l) => l.actor))).sort(),
    [dropdownItems],
  );
  const actions = useMemo<string[]>(
    () => Array.from(new Set(dropdownItems.map((l) => l.action))).sort(),
    [dropdownItems],
  );

  // Compute the date range from the preset or custom dates.
  const dateRange = useMemo(() => {
    if (datePreset === 'all' && !customFrom && !customTo) return null;
    const now = Date.now();
    const day = 86_400_000;
    let from: number | null = null;
    let to: number | null = null;
    if (datePreset === 'today') from = now - day;
    if (datePreset === '7d') from = now - 7 * day;
    if (datePreset === '30d') from = now - 30 * day;
    if (datePreset === '90d') from = now - 90 * day;
    if (customFrom) from = new Date(customFrom).getTime();
    if (customTo) to = new Date(customTo).getTime() + day; // inclusive end of day
    return { from, to };
  }, [datePreset, customFrom, customTo]);

  // Server-side filtered + paginated list — replaces the old client-side `auditLogs.filter(...)`.
  const { data, isLoading } = useAuditLogs({
    actor: actorFilter,
    action: actionFilter,
    q: query || undefined,
    from: dateRange?.from != null ? new Date(dateRange.from).toISOString() : undefined,
    to: dateRange?.to != null ? new Date(dateRange.to).toISOString() : undefined,
    page: 1,
    limit: 100,
  });
  const filtered: AuditLog[] = data?.items ?? [];
  const total = data?.meta?.total ?? 0;

  return (
    <div className="space-y-4">
      {/* Immutable banner */}
      <div className="surface-card p-4 flex items-start gap-3">
        <div className="size-10 rounded-2xl bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)] grid place-items-center shrink-0">
          <Lock className="size-5" />
        </div>
        <div className="flex-1">
          <div className="font-semibold flex items-center gap-2">
            {t('audit.immutable')}
            <Badge variant="outline" className="rounded-full text-[10px] uppercase">{t('audit.immutable')}</Badge>
          </div>
          <p className="text-sm text-[var(--muted-foreground)] mt-1">{t('audit.immutable.desc')}</p>
        </div>
        <AuditExportButton total={total} />
      </div>

      {isLoading && (
        <div className="surface-card p-8 text-center text-[var(--muted-foreground)]">Loading…</div>
      )}

      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${t('common.search')} ${t('common.action').toLowerCase()}…`}
            className="h-10 rounded-full bg-[var(--accent)]/60 border-transparent ps-10"
          />
        </div>
        <Select value={actorFilter} onValueChange={setActorFilter}>
          <SelectTrigger className="w-[180px] h-10 rounded-full">
            <SelectValue placeholder={t('audit.filter.actor')} />
          </SelectTrigger>
          <SelectContent className="rounded-2xl">
            <SelectItem value="ALL">{t('common.all')}</SelectItem>
            {actors.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={actionFilter} onValueChange={setActionFilter}>
          <SelectTrigger className="w-[200px] h-10 rounded-full">
            <SelectValue placeholder={t('audit.filter.action')} />
          </SelectTrigger>
          <SelectContent className="rounded-2xl">
            <SelectItem value="ALL">{t('common.all')}</SelectItem>
            {actions.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
          </SelectContent>
        </Select>

        {/* Date-range filter */}
        <Popover open={datePopoverOpen} onOpenChange={setDatePopoverOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="h-10 rounded-full gap-2">
              <Calendar className="size-4" />
              <span className="hidden sm:inline">
                {datePreset === 'all' && !customFrom && !customTo
                  ? t('audit.filter.dateRange')
                  : datePreset !== 'all'
                    ? { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' }[datePreset]
                    : 'Custom range'}
              </span>
              {(datePreset !== 'all' || customFrom || customTo) && (
                <span className="size-1.5 rounded-full bg-[var(--primary)]" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[280px] p-4 rounded-2xl" align="end">
            <div className="space-y-3">
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] font-semibold">
                {t('audit.filter.dateRange')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { value: 'all', label: 'All time' },
                  { value: 'today', label: 'Today' },
                  { value: '7d', label: '7 days' },
                  { value: '30d', label: '30 days' },
                  { value: '90d', label: '90 days' },
                ] as { value: DateRangePreset; label: string }[]).map((p) => (
                  <button
                    key={p.value}
                    onClick={() => {
                      setDatePreset(p.value);
                      setCustomFrom('');
                      setCustomTo('');
                    }}
                    className={cn(
                      'rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                      datePreset === p.value && !customFrom && !customTo
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'hover:bg-[var(--accent)]/60'
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="border-t border-[var(--border)] pt-3 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] font-semibold">
                  Custom range
                </div>
                <div className="space-y-2">
                  <div>
                    <Label className="text-[10px]">From</Label>
                    <Input
                      type="date"
                      value={customFrom}
                      onChange={(e) => { setCustomFrom(e.target.value); setDatePreset('all'); }}
                      className="h-9 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">To</Label>
                    <Input
                      type="date"
                      value={customTo}
                      onChange={(e) => { setCustomTo(e.target.value); setDatePreset('all'); }}
                      className="h-9 rounded-xl text-sm"
                    />
                  </div>
                </div>
              </div>
              {(datePreset !== 'all' || customFrom || customTo) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full rounded-full"
                  onClick={() => {
                    setDatePreset('all');
                    setCustomFrom('');
                    setCustomTo('');
                  }}
                >
                  Clear date filter
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Timeline */}
      <div className="surface-card p-6">
        <ol className="relative border-s-2 border-[var(--border)] ms-3 space-y-6">
          {filtered.map((log, i) => (
            <AuditTimelineEntry key={log.id} log={log} index={i} locale={locale} reducedMotion={reducedMotion} />
          ))}
          {filtered.length === 0 && (
            <li className="text-sm text-[var(--muted-foreground)] text-center py-6">{t('common.empty')}</li>
          )}
        </ol>
      </div>
    </div>
  );
}

function AuditTimelineEntry({
  log,
  index,
  locale,
  reducedMotion,
}: {
  log: AuditLog;
  index: number;
  locale: Locale;
  reducedMotion: boolean;
}) {
  return (
    <motion.li
      initial={reducedMotion ? false : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(index * 0.02, 0.4) }}
      className="ms-6 relative"
    >
      {/* Dot */}
      <span className="absolute -start-[31px] top-1.5 size-3 rounded-full bg-[var(--primary)] ring-4 ring-[var(--surface)]" />
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-semibold text-sm">{log.actor}</span>
        <code className="text-xs bg-[var(--accent)] text-[var(--accent-foreground)] px-1.5 py-0.5 rounded-md">
          {log.action}
        </code>
        <span className="text-xs text-[var(--muted-foreground)] tnum">
          {formatDateTime(log.createdAt, locale)}
        </span>
        {log.ip && (
          <span className="text-xs text-[var(--muted-foreground)] font-mono">· {log.ip}</span>
        )}
      </div>
      <div className="text-sm text-[var(--muted-foreground)] mt-1">
        <span className="font-mono text-xs">{log.targetType}:</span>{' '}
        <span className="font-medium text-[var(--foreground)]">{truncateMiddle(log.targetLabel ?? '', 64)}</span>
      </div>
      {log.metadata?.reason != null && (
        <div className="text-xs text-[var(--muted-foreground)] mt-1">
          Reason: <code className="font-mono">{String(log.metadata.reason)}</code>
        </div>
      )}
      {log.metadata?.dual_control != null && (
        <Badge variant="outline" className="rounded-full mt-2 text-[10px]">
          <ShieldCheck className="size-3 me-1" /> dual control
        </Badge>
      )}
    </motion.li>
  );
}

// ── AuditExportButton ───────────────────────────────────────────────────
// Inline dropdown that triggers the /audit/export endpoint with a chosen
// format. Wraps the useAuditExport hook which handles the download +
// rate-limit + audit-the-export-itself (SOC 2 requirement).

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Loader2 } from 'lucide-react';

function AuditExportButton({ total }: { total: number }) {
  const exportMut = useAuditExport();
  const { t } = useLocale();

  const handle = (format: 'csv' | 'json' | 'jsonl') => {
    // Default to last 30 days if no date filter is set in the toolbar.
    // In a richer UI we'd pass the current toolbar filters through.
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 86_400_000);
    exportMut.mutate({ format, from: from.toISOString(), to: to.toISOString() });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="rounded-full gap-2"
          disabled={exportMut.isPending || total === 0}
        >
          {exportMut.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          <span className="hidden sm:inline">{t('audit.export')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-2xl">
        <DropdownMenuLabel>Export {total} rows</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => handle('csv')} className="gap-2 cursor-pointer">
          <Download className="size-4" /> CSV (RFC 4180)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handle('json')} className="gap-2 cursor-pointer">
          <Download className="size-4" /> JSON (array)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handle('jsonl')} className="gap-2 cursor-pointer">
          <Download className="size-4" /> NDJSON (streaming)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-xs text-[var(--muted-foreground)]">
          Last 30 days · max 100K rows · audit-logged
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
