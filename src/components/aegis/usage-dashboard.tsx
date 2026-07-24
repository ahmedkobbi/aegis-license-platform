'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Gauge,
  TrendingUp,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Users,
  Activity,
  Zap,
  HardDrive,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { StatCard } from './stat-card';
import {
  featureFlags,
  usageEvents,
  computeRollups,
  getApproachingLimitCustomers,
  flagByKey,
} from '@/lib/entitlements';
import { useCustomers } from '@/lib/hooks';;
import { formatNumber, formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const AXIS = { fill: 'var(--muted-foreground)', fontSize: 11 };

export function UsageDashboard() {

  const { data: customersData } = useCustomers();
  const customers = customersData?.items ?? [];
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [selectedFeature, setSelectedFeature] = useState<string>('api-calls');

  const rollups = useMemo(() => computeRollups(), []);
  const approaching = useMemo(() => getApproachingLimitCustomers(), []);

  // Top customers by total usage (all features combined).
  const topCustomers = useMemo(() => {
    const byCustomer = new Map<string, number>();
    for (const ev of usageEvents) {
      byCustomer.set(ev.customerId, (byCustomer.get(ev.customerId) ?? 0) + ev.quantity);
    }
    return Array.from(byCustomer.entries())
      .map(([customerId, total]) => {
        const customer = customers.find((c) => c.id === customerId);
        return { customer, total };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, []);

  // 30-day time series for the selected feature.
  const timeSeries = useMemo(() => {
    const now = Date.now();
    const day = 86_400_000;
    const series: { date: string; count: number }[] = [];
    for (let d = 29; d >= 0; d--) {
      const dayStart = new Date(now - d * day).toISOString().slice(0, 10);
      const dayEvents = usageEvents.filter(
        (e) => e.feature === selectedFeature && e.timestamp.slice(0, 10) === dayStart,
      );
      series.push({
        date: dayStart,
        count: dayEvents.reduce((sum, e) => sum + e.quantity, 0),
      });
    }
    return series;
  }, [selectedFeature]);

  // Per-customer breakdown for the selected feature.
  const customerBreakdown = useMemo(() => {
    return rollups
      .filter((r) => r.feature === selectedFeature && r.limitQuantity !== null)
      .sort((a, b) => (b.percentage ?? 0) - (a.percentage ?? 0))
      .map((r) => {
        const customer = customers.find((c) => c.id === r.customerId);
        return { ...r, customer };
      });
  }, [rollups, selectedFeature]);

  const selectedFlag = flagByKey(selectedFeature);

  // KPIs
  const totalEvents = usageEvents.length;
  const meteredFlags = featureFlags.filter((f) => f.metered);
  const customersOverLimit = approaching.filter((a) => a.rollup.state === 'exceeded').length;
  const customersApproaching = approaching.filter((a) => a.rollup.state !== 'exceeded').length;

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="overview.kpi.activeLicenses"
          value={formatNumber(totalEvents, locale)}
          deltaPct={12.4}
          deltaLabel="overview.kpi.delta.week"
          icon={Activity}
          accent="info"
          spark={timeSeries.map((d) => d.count).slice(-14)}
        />
        <StatCard
          label={"Metered features" as any}
          value={String(meteredFlags.length)}
          icon={Gauge}
          accent="default"
        />
        <StatCard
          label={"Approaching limit" as any}
          value={String(customersApproaching)}
          deltaPct={-8.2}
          deltaLabel="overview.kpi.delta.week"
          icon={TrendingUp}
          accent="warning"
        />
        <StatCard
          label={"Over limit" as any}
          value={String(customersOverLimit)}
          icon={AlertTriangle}
          accent="default"
        />
      </div>

      {/* Approaching-limits alert panel */}
      {approaching.length > 0 && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card p-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-2xl bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[var(--warning)] grid place-items-center">
                <AlertTriangle className="size-4.5" />
              </div>
              <div>
                <h3 className="font-semibold">Customers approaching or exceeding limits</h3>
                <p className="text-xs text-[var(--muted-foreground)]">These customers may need a plan upgrade or a temporary limit override.</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="rounded-full gap-2" onClick={() => toast.success('Exported approaching-limit report')}>
              <Download className="size-3.5" /> Export
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {approaching.slice(0, 6).map((item, i) => (
              <motion.div
                key={`${item.customer.id}-${item.flag.key}`}
                initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.04 }}
                className={cn(
                  'rounded-2xl p-3 flex items-center gap-3',
                  item.rollup.state === 'exceeded'
                    ? 'severity-wipe'
                    : 'severity-lock'
                )}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{item.customer.name}</div>
                  <div className="text-xs text-[var(--muted-foreground)]">{item.flag.label}</div>
                </div>
                <div className="text-end shrink-0">
                  <div className="num-display text-lg leading-none">
                    {formatNumber(item.rollup.totalQuantity, locale)}
                    {item.rollup.limitQuantity && <span className="text-xs text-[var(--muted-foreground)]"> / {formatNumber(item.rollup.limitQuantity, locale)}</span>}
                  </div>
                  <div className={cn(
                    'text-xs font-medium tnum',
                    item.rollup.state === 'exceeded' ? 'text-[var(--destructive)]' : 'text-[var(--warning)]'
                  )}>
                    {item.rollup.percentage?.toFixed(0)}%
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Feature selector + time-series chart */}
      <div className="surface-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold">Usage over time</h3>
            <p className="text-xs text-[var(--muted-foreground)]">30-day trend for the selected metered feature</p>
          </div>
          <div className="flex gap-1.5">
            {meteredFlags.map((f) => (
              <button
                key={f.key}
                onClick={() => setSelectedFeature(f.key)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-medium transition-colors flex items-center gap-1.5',
                  selectedFeature === f.key
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)]/60'
                )}
              >
                {f.key === 'storage-gb' ? <HardDrive className="size-3" /> : f.key === 'exports' ? <Download className="size-3" /> : <Zap className="size-3" />}
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={timeSeries} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="date"
              tick={AXIS}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatDate(v as string, locale, { month: 'numeric', day: 'numeric' })}
              interval={4}
            />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => formatNumber(v as number, locale, { notation: 'compact' })} />
            <Tooltip
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 16,
                fontSize: 12,
                boxShadow: 'var(--shadow-pop)',
              }}
              formatter={(v) => [formatNumber(v as number, locale), selectedFlag?.label]}
            />
            <Area type="monotone" dataKey="count" stroke="var(--primary)" strokeWidth={2.5} fill="url(#usageFill)" dot={false} activeDot={{ r: 5 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Top customers + per-customer breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top customers by total usage */}
        <div className="surface-card p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-9 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
              <Users className="size-4.5" />
            </div>
            <div>
              <h3 className="font-semibold">Top customers by usage</h3>
              <p className="text-xs text-[var(--muted-foreground)]">All metered features combined</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={topCustomers.map((c) => ({ name: c.customer?.name ?? c.customer?.email ?? 'Unknown', total: c.total }))} layout="vertical" margin={{ top: 0, right: 12, left: 80, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
              <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => formatNumber(v as number, locale, { notation: 'compact' })} />
              <YAxis type="category" dataKey="name" tick={{ ...AXIS, fontSize: 10 }} axisLine={false} tickLine={false} width={80} />
              <Tooltip
                contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, fontSize: 12 }}
                formatter={(v) => [formatNumber(v as number, locale), 'Total usage']}
              />
              <Bar dataKey="total" radius={[0, 8, 8, 0]} maxBarSize={16}>
                {topCustomers.map((_, i) => (
                  <Cell key={i} fill="var(--primary)" opacity={0.4 + (1 - i / topCustomers.length) * 0.6} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Per-customer limit utilization */}
        <div className="surface-card p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-9 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
              <Gauge className="size-4.5" />
            </div>
            <div>
              <h3 className="font-semibold">Limit utilization — {selectedFlag?.label}</h3>
              <p className="text-xs text-[var(--muted-foreground)]">Current period usage vs. limit</p>
            </div>
          </div>
          <div className="space-y-2 max-h-[240px] overflow-y-auto scroll-soft">
            {customerBreakdown.map((r, i) => (
              <motion.div
                key={r.customerId}
                initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                className="flex items-center gap-3"
              >
                <span className="text-base shrink-0">{r.customer?.countryFlag}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-sm font-medium truncate">{r.customer?.name ?? r.customerId}</span>
                    <span className="text-xs tnum text-[var(--muted-foreground)] shrink-0">
                      {formatNumber(r.totalQuantity, locale)} / {formatNumber(r.limitQuantity ?? 0, locale)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--muted)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        r.state === 'exceeded' ? 'bg-[var(--destructive)]' :
                        r.state === 'warning' ? 'bg-[var(--warning)]' :
                        r.state === 'approaching' ? 'bg-[var(--warning)]' :
                        'bg-[var(--primary)]'
                      )}
                      style={{ width: `${Math.min(100, r.percentage ?? 0)}%` }}
                    />
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    'rounded-full text-[10px] shrink-0 w-12 justify-center',
                    r.state === 'exceeded' && 'text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]',
                    r.state === 'warning' && 'text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_30%,transparent)]',
                    r.state === 'approaching' && 'text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_30%,transparent)]',
                  )}
                >
                  {r.percentage?.toFixed(0)}%
                </Badge>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
