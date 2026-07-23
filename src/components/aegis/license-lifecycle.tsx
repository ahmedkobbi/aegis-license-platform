'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Clock,
  CheckCircle2,
  XCircle,
  PauseCircle,
  Ban,
  Play,
  ArrowRight,
  History,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAuditLogs, useLicenses } from '@/lib/hooks';
import { type LicenseStatus } from '@/lib/mock-data';
import { LicenseStatusBadge } from './status-badges';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * License lifecycle state machine viewer.
 *
 * Per master spec §8.2: "Lifecycle states: PENDING → ACTIVE/TRIAL →
 * EXPIRED/SUSPENDED/REVOKED/BANNED, with every transition audit-logged."
 *
 * Shows the full state machine visually + the transition history for any
 * selected license. Admins can see exactly how a license got to its
 * current state and what states it can transition to.
 */

const STATES: LicenseStatus[] = ['PENDING', 'ACTIVE', 'TRIAL', 'SUSPENDED', 'EXPIRED', 'REVOKED', 'BANNED'];

const STATE_META: Record<LicenseStatus, { icon: React.ComponentType<{ className?: string }>; color: string; description: string }> = {
  PENDING: { icon: Clock, color: 'var(--muted-foreground)', description: 'Issued but not yet activated' },
  ACTIVE: { icon: CheckCircle2, color: 'var(--success)', description: 'Activated and currently valid' },
  TRIAL: { icon: Play, color: 'var(--info)', description: 'Trial period — will expire to ACTIVE or EXPIRED' },
  SUSPENDED: { icon: PauseCircle, color: 'var(--warning)', description: 'Temporarily disabled (payment failure or admin action). Reversible.' },
  EXPIRED: { icon: XCircle, color: 'var(--muted-foreground)', description: 'Past its expiry date. Can be renewed.' },
  REVOKED: { icon: XCircle, color: 'var(--destructive)', description: 'Permanently invalidated. Cannot be reactivated.' },
  BANNED: { icon: Ban, color: 'var(--destructive)', description: 'Banned for tamper violations. Cannot be reactivated.' },
};

// Valid transitions — which states can follow which.
const TRANSITIONS: Record<LicenseStatus, LicenseStatus[]> = {
  PENDING: ['ACTIVE', 'TRIAL', 'EXPIRED', 'REVOKED'],
  ACTIVE: ['SUSPENDED', 'EXPIRED', 'REVOKED', 'BANNED'],
  TRIAL: ['ACTIVE', 'EXPIRED', 'REVOKED', 'BANNED'],
  SUSPENDED: ['ACTIVE', 'REVOKED', 'BANNED'],
  EXPIRED: ['ACTIVE', 'REVOKED'],
  REVOKED: [],
  BANNED: [],
};

export function LicenseLifecycleView() {
  const { data: licensesData } = useLicenses();
  const licenses = licensesData?.items ?? [];
  const { data: auditData } = useAuditLogs();
  const auditLogs = auditData?.items ?? [];
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [selectedLicenseId, setSelectedLicenseId] = useState(licenses[0]?.id ?? '');

  const selectedLicense = licenses.find((l) => l.id === selectedLicenseId);
  const transitions = useMemo(() => {
    if (!selectedLicense) return [];
    return auditLogs
      .filter((log) => log.targetType === 'License' && log.targetId === selectedLicense.id)
      .filter((log) => log.action.startsWith('license.'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [selectedLicense]);

  // Count licenses in each state.
  const stateCounts = useMemo(() => {
    const counts: Record<LicenseStatus, number> = { PENDING: 0, ACTIVE: 0, TRIAL: 0, SUSPENDED: 0, EXPIRED: 0, REVOKED: 0, BANNED: 0 };
    for (const l of licenses) {
      counts[l.status]++;
    }
    return counts;
  }, []);

  return (
    <div className="space-y-4">
      {/* State machine diagram */}
      <div className="surface-card p-5">
        <h3 className="font-semibold mb-4 flex items-center gap-2">
          <Play className="size-4" /> License state machine
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {STATES.map((state, i) => {
            const meta = STATE_META[state];
            const count = stateCounts[state];
            return (
              <div key={state} className="flex items-center gap-2">
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className={cn(
                    'rounded-2xl p-3 border-2 min-w-[120px]',
                    count > 0
                      ? 'border-[color-mix(in_oklch,var(--foreground)_15%,transparent)]'
                      : 'border-transparent opacity-40'
                  )}
                  style={{ borderColor: count > 0 ? `color-mix(in oklch, ${meta.color} 30%, transparent)` : undefined }}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <meta.icon className="size-4" style={{ color: meta.color }} />
                    <span className="text-xs font-semibold uppercase">{state}</span>
                  </div>
                  <div className="num-display text-xl" style={{ color: count > 0 ? meta.color : 'var(--muted-foreground)' }}>
                    {count}
                  </div>
                  <div className="text-[10px] text-[var(--muted-foreground)] mt-0.5 leading-tight">{meta.description}</div>
                </motion.div>
                {i < STATES.length - 1 && (
                  <ArrowRight className="size-3 text-[var(--muted-foreground)] shrink-0 flip-rtl" />
                )}
              </div>
            );
          })}
        </div>

        {/* Valid transitions legend */}
        <div className="mt-4 pt-3 border-t border-[var(--border)]">
          <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-2">Valid transitions</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(TRANSITIONS).map(([from, tos]) => (
              tos.length > 0 && (
                <Badge key={from} variant="outline" className="rounded-full text-[10px] gap-1">
                  <span className="font-medium">{from}</span>
                  <ArrowRight className="size-2.5" />
                  <span className="text-[var(--muted-foreground)]">{tos.join(', ')}</span>
                </Badge>
              )
            ))}
          </div>
        </div>
      </div>

      {/* Per-license transition history */}
      <div className="surface-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <History className="size-5 text-[var(--muted-foreground)]" />
            <h3 className="font-semibold">Transition history</h3>
          </div>
          <select
            value={selectedLicenseId}
            onChange={(e) => setSelectedLicenseId(e.target.value)}
            className="h-9 rounded-full bg-[var(--accent)] border-transparent px-3 text-sm"
          >
            {licenses.map((l) => (
              <option key={l.id} value={l.id}>{l.key}</option>
            ))}
          </select>
        </div>

        {selectedLicense && (
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm text-[var(--muted-foreground)]">Current state:</span>
            <LicenseStatusBadge status={selectedLicense.status} />
          </div>
        )}

        {transitions.length === 0 ? (
          <div className="text-sm text-[var(--muted-foreground)] py-6 text-center">
            No transitions recorded for this license yet.
          </div>
        ) : (
          <ol className="relative border-s-2 border-[var(--border)] ms-3 space-y-4">
            {transitions.map((log, i) => (
              <motion.li
                key={log.id}
                initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                className="ms-6 relative"
              >
                <span
                  className="absolute -start-[31px] top-1.5 size-3 rounded-full ring-4 ring-[var(--surface)]"
                  style={{ background: 'var(--primary)' }}
                />
                <div className="flex items-baseline gap-2">
                  <code className="text-xs bg-[var(--accent)] text-[var(--accent-foreground)] px-1.5 py-0.5 rounded-md">
                    {log.action}
                  </code>
                  <span className="text-xs text-[var(--muted-foreground)] tnum">
                    {formatDateTime(log.createdAt, locale)}
                  </span>
                </div>
                <div className="text-sm mt-1">
                  <span className="font-medium">{log.actor}</span>
                  {log.metadata?.oldStatus && log.metadata?.newStatus && (
                    <span className="text-[var(--muted-foreground)]">
                      {' '}changed status from{' '}
                      <code className="font-mono text-xs">{String(log.metadata.oldStatus)}</code>
                      {' '}to{' '}
                      <code className="font-mono text-xs font-medium">{String(log.metadata.newStatus)}</code>
                    </span>
                  )}
                  {log.metadata?.reason && (
                    <div className="text-xs text-[var(--muted-foreground)] mt-0.5">
                      Reason: <code className="font-mono">{String(log.metadata.reason)}</code>
                    </div>
                  )}
                </div>
              </motion.li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
