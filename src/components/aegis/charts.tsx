'use client';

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
import { formatCurrency, formatNumber, formatDate } from '@/lib/format';

const AXIS = { fill: 'var(--muted-foreground)', fontSize: 11 };

export function MrrChart({ data }: { data: { date: string; mrr: number }[] }) {
  const { locale, t } = useLocale();
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
        <defs>
          <linearGradient id="mrrFill" x1="0" y1="0" x2="0" y2="1">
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
          tickFormatter={(v) => formatDate(v, locale, { month: 'short', year: '2-digit' })}
        />
        <YAxis
          tick={AXIS}
          axisLine={false}
          tickLine={false}
          width={56}
          tickFormatter={(v) => formatCurrency(v as number, locale).replace(/\.00$/, '')}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            fontSize: 12,
            boxShadow: 'var(--shadow-pop)',
          }}
          labelStyle={{ color: 'var(--muted-foreground)' }}
          formatter={(v) => [formatCurrency(v as number, locale), t('overview.kpi.mrr')]}
        />
        <Area
          type="monotone"
          dataKey="mrr"
          stroke="var(--primary)"
          strokeWidth={2.5}
          fill="url(#mrrFill)"
          dot={false}
          activeDot={{ r: 5, fill: 'var(--primary)', strokeWidth: 2, stroke: 'var(--surface)' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function ActivationsChart({ data }: { data: { date: string; count: number }[] }) {
  const { locale } = useLocale();
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={AXIS}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => formatDate(v, locale, { month: 'numeric', day: 'numeric' })}
          interval={4}
        />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={28} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            fontSize: 12,
            boxShadow: 'var(--shadow-pop)',
          }}
          cursor={{ fill: 'var(--accent)', opacity: 0.4 }}
        />
        <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={16}>
          {data.map((entry, i) => (
            <Cell key={i} fill="var(--primary)" opacity={0.5 + (entry.count / 32) * 0.5} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TamperChart({ data }: { data: { date: string; count: number }[] }) {
  const { locale } = useLocale();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={AXIS}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => formatDate(v, locale, { month: 'numeric', day: 'numeric' })}
          interval={2}
        />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={28} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            fontSize: 12,
            boxShadow: 'var(--shadow-pop)',
          }}
          cursor={{ fill: 'var(--accent)', opacity: 0.4 }}
        />
        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={14} fill="var(--destructive)" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GeoBar({ data }: { data: { country: string; flag: string; count: number }[] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="space-y-2">
      {data.slice(0, 8).map((d) => (
        <div key={d.country} className="flex items-center gap-3">
          <span className="text-base w-6 text-center">{d.flag}</span>
          <span className="text-sm flex-1 truncate">{d.country}</span>
          <div className="flex-1 h-2 rounded-full bg-[var(--muted)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--chart-6)]"
              style={{ width: `${(d.count / max) * 100}%` }}
            />
          </div>
          <span className="text-sm tnum font-semibold w-6 text-end">{formatNumber(d.count, 'en')}</span>
        </div>
      ))}
    </div>
  );
}
