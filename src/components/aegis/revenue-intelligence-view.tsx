'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Users,
  Repeat,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Globe,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
} from 'recharts';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { StatCard } from './stat-card';
// Revenue intelligence data is fetched via API hooks (TanStack Query)
// The computation functions are server-side only (src/lib/revenue-intelligence.ts)
// and are called from the API routes.
// Import the API hooks — these call the real backend endpoints.
// In production, these replace the direct computation imports above.
import {
  useRevenueSummary,
  useRevenueWaterfall,
  useNrr,
  useCohorts,
  useRevenueSegments,
} from '@/lib/hooks';
import { formatCurrency, formatNumber, formatRelative } from '@/lib/format';
import { SkeletonStatGrid, SkeletonPanel } from './skeleton';
import { useState as useReactState, useEffect } from 'react';
import { cn } from '@/lib/utils';

const AXIS = { fill: 'var(--muted-foreground)', fontSize: 11 };

type SegmentDimension = 'plan' | 'product' | 'geography';

export function RevenueIntelligenceView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [segmentDim, setSegmentDim] = useReactState<SegmentDimension>('plan');

  // Data fetched via API hooks (TanStack Query) — server-side computation
  const summaryQuery = useRevenueSummary();
  const breakdownQuery = useRevenueWaterfall();
  const nrrQuery = useNrr();
  const cohortsQuery = useCohorts();
  const segmentsQuery = useRevenueSegments(segmentDim);

  const summary = summaryQuery.data;
  const breakdown = breakdownQuery.data;
  const nrrData = nrrQuery.data;
  const cohorts = cohortsQuery.data;
  const segments = segmentsQuery.data;

  const loading = summaryQuery.isLoading || breakdownQuery.isLoading;

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonStatGrid />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonPanel />
          <SkeletonPanel />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── KPI Row ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label={'Current MRR' as any}
          value={formatCurrency(summary.currentMrrCents, locale)}
          deltaPct={summary.mrrGrowthRate}
          deltaLabel={"vs last month" as any}
          icon={DollarSign}
          accent="success"
          spark={breakdown.map((d) => d.endingMrrCents)}
        />
        <StatCard
          label={'Annual Run Rate (ARR)' as any}
          value={formatCurrency(summary.arrCents, locale)}
          icon={TrendingUp}
          accent="info"
        />
        <StatCard
          label={'Net Revenue Retention' as any}
          value={`${summary.nrr.toFixed(1)}%`}
          deltaPct={summary.nrr > 100 ? 5.2 : -2.1}
          deltaLabel={(summary.nrr > 100 ? 'Healthy (>100%)' : 'Needs attention (<100%)') as any}
          icon={Repeat}
          accent={summary.nrr > 100 ? 'success' : 'warning'}
        />
        <StatCard
          label={'Active Customers' as any}
          value={String(summary.totalActiveCustomers)}
          deltaPct={3.4}
          deltaLabel={"vs last month" as any}
          icon={Users}
          accent="default"
        />
      </div>

      {/* ── MRR Waterfall + NRR Gauge ──────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* MRR Waterfall — shows WHERE revenue changes come from */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card p-5 lg:col-span-2"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold">Revenue Waterfall</h3>
              <p className="text-xs text-[var(--muted-foreground)]">Monthly MRR movements — new, expansion, contraction, churned</p>
            </div>
            <div className="flex gap-3 text-xs">
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[var(--success)]" />New</span>
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[var(--info)]" />Expansion</span>
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[var(--warning)]" />Contraction</span>
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[var(--destructive)]" />Churned</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={breakdown.map((b) => ({
              month: b.month,
              New: b.newMrrCents / 100,
              Expansion: b.expansionMrrCents / 100,
              Contraction: -(b.contractionMrrCents / 100),
              Churned: -(b.churnedMrrCents / 100),
              Reactivation: b.reactivationMrrCents / 100,
            }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => v.toString().slice(5)} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => `$${Math.abs(Number(v))}`} />
              <Tooltip
                contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, fontSize: 12 }}
                formatter={(v: number) => [`${v >= 0 ? '+' : ''}$${v}`, '']}
              />
              <Bar dataKey="New" stackId="a" fill="var(--success)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Expansion" stackId="a" fill="var(--info)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Reactivation" stackId="a" fill="var(--chart-6)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Contraction" stackId="a" fill="var(--warning)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Churned" stackId="a" fill="var(--destructive)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* NRR Gauge */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="surface-card p-5"
        >
          <h3 className="font-semibold mb-1">Net Revenue Retention</h3>
          <p className="text-xs text-[var(--muted-foreground)] mb-4">The metric investors care about most</p>
          <ResponsiveContainer width="100%" height={200}>
            <RadialBarChart
              innerRadius="70%"
              outerRadius="100%"
              data={[{ name: 'NRR', value: Math.min(summary.nrr, 150), fill: summary.nrr > 100 ? 'var(--success)' : 'var(--warning)' }]}
              startAngle={90}
              endAngle={-270}
            >
              <PolarAngleAxis type="number" domain={[0, 150]} tick={false} />
              <RadialBar background dataKey="value" cornerRadius={20} />
              <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" className="num-display" fill="var(--foreground)" fontSize="32" fontWeight="800">
                {summary.nrr.toFixed(1)}%
              </text>
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-3 mt-4 text-center">
            <div className="rounded-2xl p-3 bg-[color-mix(in_oklch,var(--success)_8%,transparent)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">GRR</div>
              <div className="num-display text-lg text-[var(--success)]">{summary.grossRevenueRetention.toFixed(1)}%</div>
            </div>
            <div className="rounded-2xl p-3 bg-[color-mix(in_oklch,var(--info)_8%,transparent)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">ARPU</div>
              <div className="num-display text-lg text-[var(--info)]">{formatCurrency(summary.arpu, locale)}</div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* ── MRR Trend + Revenue Segments ───────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* MRR Trend */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card p-5"
        >
          <h3 className="font-semibold mb-1">MRR Trend (12 months)</h3>
          <p className="text-xs text-[var(--muted-foreground)] mb-4">Monthly recurring revenue over time</p>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={breakdown ?? []}>
              <defs>
                <linearGradient id="mrrGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => v.toString().slice(5)} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => formatCurrency(v as number, locale).replace(/\.00$/, '')} />
              <Tooltip
                contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, fontSize: 12 }}
                formatter={(v: number) => [formatCurrency(v, locale), 'MRR']}
              />
              <Area type="monotone" dataKey="mrr" stroke="var(--primary)" strokeWidth={2.5} fill="url(#mrrGrad)" dot={false} activeDot={{ r: 5 }} />
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Revenue by Segment */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="surface-card p-5"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold">Revenue by Segment</h3>
              <p className="text-xs text-[var(--muted-foreground)]">MRR distribution</p>
            </div>
            <div className="flex gap-1.5">
              {(['plan', 'product', 'geography'] as SegmentDimension[]).map((dim) => (
                <button
                  key={dim}
                  onClick={() => setSegmentDim(dim)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                    segmentDim === dim
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                      : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)]/60'
                  )}
                >
                  {dim}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            {segments.map((seg, i) => {
              const maxMrr = Math.max(...segments.map((s) => s.mrrCents), 1);
              const widthPct = (seg.mrrCents / maxMrr) * 100;
              const colors = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--info)', 'var(--chart-4)', 'var(--chart-5)'];
              return (
                <motion.div
                  key={seg.label}
                  initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center gap-3"
                >
                  <span className="text-sm font-medium w-28 truncate capitalize">{seg.label}</span>
                  <div className="flex-1 h-7 rounded-full bg-[var(--muted)] overflow-hidden">
                    <motion.div
                      className="h-full rounded-full flex items-center justify-end pe-3"
                      style={{ background: colors[i % colors.length] }}
                      initial={reducedMotion ? false : { width: 0 }}
                      animate={{ width: `${widthPct}%` }}
                      transition={{ delay: i * 0.04, type: 'spring', stiffness: 120, damping: 20 }}
                    >
                      <span className="text-[10px] text-white font-medium tnum">{seg.percentage}%</span>
                    </motion.div>
                  </div>
                  <span className="text-sm font-semibold tnum w-20 text-end">{formatCurrency(seg.mrrCents, locale).replace(/\.00$/, '')}</span>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* ── Cohort Table ───────────────────────────────────────────── */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-card p-5"
      >
        <h3 className="font-semibold mb-1">Customer Cohort Analysis</h3>
        <p className="text-xs text-[var(--muted-foreground)] mb-4">
          Retention rate by signup month — each row is a cohort, each column is months since signup
        </p>
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">
                <th className="text-start font-medium px-3 py-2 sticky start-0 bg-[var(--surface)]">Cohort</th>
                <th className="text-end font-medium px-3 py-2">Size</th>
                <th className="text-end font-medium px-3 py-2">Initial MRR</th>
                {Array.from({ length: 12 }).map((_, i) => (
                  <th key={i} className="text-end font-medium px-3 py-2">M{i}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((row, ri) => (
                <motion.tr
                  key={row.cohortMonth}
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: ri * 0.03 }}
                  className="border-t border-[var(--border)]"
                >
                  <td className="px-3 py-2 font-medium tnum">{row.cohortMonth}</td>
                  <td className="px-3 py-2 text-end tnum">{row.cohortSize}</td>
                  <td className="px-3 py-2 text-end tnum text-[var(--muted-foreground)]">{formatCurrency(row.initialMrrCents, locale).replace(/\.00$/, '')}</td>
                  {row.cells.map((cell, ci) => {
                    const rate = cell.retentionRate;
                    const bg = rate === 0 ? 'transparent'
                      : rate > 80 ? 'color-mix(in oklch, var(--success) 35%, transparent)'
                      : rate > 60 ? 'color-mix(in oklch, var(--success) 22%, transparent)'
                      : rate > 40 ? 'color-mix(in oklch, var(--warning) 20%, transparent)'
                      : 'color-mix(in oklch, var(--destructive) 15%, transparent)';
                    return (
                      <td
                        key={ci}
                        className="px-1 py-2 text-end tnum text-xs rounded-lg"
                        style={{ background: bg }}
                        title={`${cell.activeCustomers}/${row.cohortSize} active · ${formatCurrency(cell.mrrCents, locale).replace(/\.00$/, '')}`}
                      >
                        {rate > 0 ? `${rate}%` : '—'}
                      </td>
                    );
                  })}
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* ── Churn Metrics ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="size-9 rounded-2xl bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)] grid place-items-center">
              <ArrowDownRight className="size-4.5" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">Logo Churn Rate</div>
              <div className="num-display text-2xl">{summary.logoChurnRate.toFixed(1)}%</div>
            </div>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">Percentage of customers who cancelled this month</p>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="size-9 rounded-2xl bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)] grid place-items-center">
              <TrendingDown className="size-4.5" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">Revenue Churn Rate</div>
              <div className="num-display text-2xl">{summary.revenueChurnRate.toFixed(1)}%</div>
            </div>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">MRR lost from churned + contracted customers</p>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="size-9 rounded-2xl bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)] grid place-items-center">
              <ArrowUpRight className="size-4.5" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">New MRR (this month)</div>
              <div className="num-display text-2xl">{formatCurrency(summary.newCustomersThisMonth * 1900, locale).replace(/\.00$/, '')}</div>
            </div>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">Revenue from customers who started this month</p>
        </div>
      </div>
    </div>
  );
}
