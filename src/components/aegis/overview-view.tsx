'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  KeyRound,
  DollarSign,
  MonitorSmartphone,
  Wallet,
  ShieldAlert,
  Activity,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { SkeletonStatGrid, SkeletonPanel } from './skeleton';
import { StatCard } from './stat-card';
import { MrrChart, ActivationsChart, TamperChart, GeoBar } from './charts';
import { WidgetGrid } from './widget-grid';
import { WorldMap } from './world-map';
import {
  computeActiveLicenseCount,
  computeMachineCount,
  computeWalletBalance,
  computeMRR,
  computeActivationSeries,
  computeMrrSeries,
  computeGeoDistribution,
  computeTamperSeries,
  auditLogs,
  tamperSignals,
  machines,
  type AuditLog,
  type TamperSignal,
} from '@/lib/mock-data';
import { formatCurrency, formatDateTime, formatRelative, truncateMiddle } from '@/lib/format';
import { cn } from '@/lib/utils';

export function OverviewView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  // Simulated loading — shows skeletons for ~600ms on first mount + on refresh.
  // In production this would be tied to TanStack Query's `isLoading` flag.
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const id = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(id);
  }, []);

  const activeLicenses = computeActiveLicenseCount();
  const machineCount = computeMachineCount();
  const walletBalance = computeWalletBalance();
  const mrr = computeMRR();
  const activationSeries = computeActivationSeries();
  const mrrSeries = computeMrrSeries();
  const geoData = computeGeoDistribution();
  const tamperSeries = computeTamperSeries();
  const recentAudit = auditLogs.slice(0, 6);
  const highRiskSignals = tamperSignals
    .filter((s) => s.riskScore >= 50)
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 5);

  const kpiSpark = activationSeries.map((d) => d.count).slice(-14);

  // Loading state — skeleton shimmer instead of bare spinner (per master spec §6.1).
  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonStatGrid />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonPanel />
          <SkeletonPanel />
          <SkeletonPanel />
          <SkeletonPanel />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="overview.kpi.activeLicenses"
          value={String(activeLicenses)}
          deltaPct={8.4}
          deltaLabel="overview.kpi.delta.week"
          icon={KeyRound}
          accent="info"
          spark={kpiSpark}
        />
        <StatCard
          label="overview.kpi.mrr"
          value={formatCurrency(mrr, locale)}
          deltaPct={4.2}
          deltaLabel="overview.kpi.delta.month"
          icon={DollarSign}
          accent="success"
          spark={mrrSeries.map((d) => d.mrr)}
        />
        <StatCard
          label="overview.kpi.machines"
          value={String(machineCount)}
          deltaPct={2.7}
          deltaLabel="overview.kpi.delta.week"
          icon={MonitorSmartphone}
          accent="default"
        />
        <StatCard
          label="overview.kpi.wallet"
          value={formatCurrency(walletBalance, locale)}
          deltaPct={11.3}
          deltaLabel="overview.kpi.delta.month"
          icon={Wallet}
          accent="warning"
        />
      </div>

      {/* Widget grid — One UI 8.5 Quick Panel: actually draggable + resizable */}
      <WidgetGrid
        resetLabel={t('overview.widgetGrid.reset')}
        widgets={[
          {
            id: 'mrr',
            title: t('overview.chart.mrr'),
            subtitle: t('overview.chart.mrr.subtitle'),
            icon: DollarSign,
            defaultSize: 'normal',
            render: () => <MrrChart data={mrrSeries} />,
          },
          {
            id: 'activations',
            title: t('overview.chart.activations'),
            subtitle: t('overview.chart.activations.subtitle'),
            icon: Activity,
            defaultSize: 'normal',
            render: () => <ActivationsChart data={activationSeries} />,
          },
          {
            id: 'geo',
            title: t('overview.chart.geo'),
            subtitle: t('overview.chart.geo.subtitle'),
            icon: MonitorSmartphone,
            defaultSize: 'wide',
            render: () => <WorldMap data={geoData} />,
          },
          {
            id: 'tamper',
            title: t('overview.chart.tamper'),
            subtitle: t('overview.chart.tamper.subtitle'),
            icon: ShieldAlert,
            accent: 'destructive',
            defaultSize: 'normal',
            render: () => <TamperChart data={tamperSeries} />,
          },
          {
            id: 'activity',
            title: t('overview.activity.title'),
            subtitle: t('overview.activity.subtitle'),
            icon: Activity,
            defaultSize: 'normal',
            render: () => (
              <ul className="divide-y divide-[var(--border)]">
                {recentAudit.map((log, i) => (
                  <AuditRow key={log.id} log={log} index={i} />
                ))}
              </ul>
            ),
          },
          {
            id: 'alerts',
            title: t('overview.alerts.title'),
            subtitle: t('overview.alerts.subtitle'),
            icon: ShieldAlert,
            accent: 'destructive',
            defaultSize: 'normal',
            render: () =>
              highRiskSignals.length === 0 ? (
                <div className="text-sm text-[var(--muted-foreground)] py-6 text-center">
                  {t('overview.alerts.empty')}
                </div>
              ) : (
                <ul className="space-y-2">
                  {highRiskSignals.map((signal, i) => (
                    <TamperRow key={signal.id} signal={signal} index={i} />
                  ))}
                </ul>
              ),
          },
        ]}
      />
    </div>
  );
}

function AuditRow({ log, index }: { log: AuditLog; index: number }) {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  return (
    <motion.li
      initial={reducedMotion ? false : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04 }}
      className="py-2.5 flex items-start gap-3"
    >
      <span className="text-xs tnum text-[var(--muted-foreground)] mt-0.5 shrink-0 font-mono">
        {formatRelative(log.createdAt, locale)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm">
          <span className="font-medium">{log.actor}</span>{' '}
          <span className="text-[var(--muted-foreground)]">·</span>{' '}
          <code className="text-xs bg-[var(--accent)] text-[var(--accent-foreground)] px-1.5 py-0.5 rounded-md">
            {log.action}
          </code>
        </div>
        <div className="text-xs text-[var(--muted-foreground)] truncate">
          {log.targetType}: {truncateMiddle(log.targetLabel, 48)}
        </div>
      </div>
    </motion.li>
  );
}

function TamperRow({ signal, index }: { signal: TamperSignal; index: number }) {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const machine = machines.find((m) => m.id === signal.machineId);
  const severity = signal.riskScore >= 80 ? 'high' : signal.riskScore >= 50 ? 'medium' : 'low';
  return (
    <motion.li
      initial={reducedMotion ? false : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04 }}
      className={cn(
        'flex items-center gap-3 rounded-2xl p-3',
        severity === 'high' && 'severity-wipe',
        severity === 'medium' && 'severity-lock'
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 text-sm">
          <code className="text-xs font-mono">{signal.signalType}</code>
          <span className="text-[var(--muted-foreground)]">·</span>
          <span className="text-xs truncate">{machine?.name ?? signal.machineId}</span>
        </div>
        <div className="text-xs text-[var(--muted-foreground)]">
          {machine?.countryFlag} {machine?.country} · {formatDateTime(signal.createdAt, locale)}
        </div>
      </div>
      <div className="text-end">
        <div className="num-display text-lg leading-none">{signal.riskScore}</div>
        <div className="text-[10px] uppercase text-[var(--muted-foreground)] tracking-wide">risk</div>
      </div>
    </motion.li>
  );
}
