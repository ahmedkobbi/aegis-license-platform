'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, Lock, ShieldCheck } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { auditLogs, type AuditLog } from '@/lib/mock-data';
import { formatDateTime, truncateMiddle } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

export function AuditView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [actorFilter, setActorFilter] = useState('ALL');

  const actors = useMemo(() => Array.from(new Set(auditLogs.map((l) => l.actor))), []);
  const actions = useMemo(() => Array.from(new Set(auditLogs.map((l) => l.action))), []);

  const filtered = useMemo(() => {
    return auditLogs.filter((l) => {
      if (actionFilter !== 'ALL' && l.action !== actionFilter) return false;
      if (actorFilter !== 'ALL' && l.actor !== actorFilter) return false;
      if (query) {
        const haystack = `${l.actor} ${l.action} ${l.targetType} ${l.targetLabel} ${l.ip ?? ''}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    });
  }, [query, actionFilter, actorFilter]);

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
        <Button variant="ghost" className="rounded-full gap-2" onClick={() => toast.success('Exported audit trail', { description: `${filtered.length} rows → audit-export.csv` })}>
          <Download className="size-4" />
          <span className="hidden sm:inline">{t('audit.export')}</span>
        </Button>
      </div>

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
  locale: string;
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
        <span className="font-medium text-[var(--foreground)]">{truncateMiddle(log.targetLabel, 64)}</span>
      </div>
      {log.metadata?.reason && (
        <div className="text-xs text-[var(--muted-foreground)] mt-1">
          Reason: <code className="font-mono">{String(log.metadata.reason)}</code>
        </div>
      )}
      {log.metadata?.dual_control && (
        <Badge variant="outline" className="rounded-full mt-2 text-[10px]">
          <ShieldCheck className="size-3 me-1" /> dual control
        </Badge>
      )}
    </motion.li>
  );
}
