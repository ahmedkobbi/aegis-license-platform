'use client';

import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMotionPrefs } from './motion-provider';
import { useLocale } from './locale-provider';
import type { TranslationKey } from '@/lib/i18n';

export function StatCard({
  label,
  value,
  deltaPct,
  deltaLabel,
  icon: Icon,
  accent = 'default',
  spark,
}: {
  label: TranslationKey;
  value: string;
  deltaPct?: number;
  deltaLabel?: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'default' | 'success' | 'warning' | 'info';
  spark?: number[];
}) {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  const accentClasses: Record<string, string> = {
    default: 'bg-[var(--accent)] text-[var(--accent-foreground)]',
    success: 'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]',
    warning: 'bg-[color-mix(in_oklch,var(--warning)_16%,transparent)] text-[var(--warning)]',
    info: 'bg-[color-mix(in_oklch,var(--info)_14%,transparent)] text-[var(--info)]',
  };

  const positive = (deltaPct ?? 0) >= 0;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      className="surface-card p-5 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <div className={cn('size-10 rounded-2xl grid place-items-center', accentClasses[accent])}>
          <Icon className="size-5" />
        </div>
        {deltaPct !== undefined && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-xs font-semibold tnum rounded-full px-2 py-0.5',
              positive
                ? 'bg-[color-mix(in_oklch,var(--success)_12%,transparent)] text-[var(--success)]'
                : 'bg-[color-mix(in_oklch,var(--destructive)_12%,transparent)] text-[var(--destructive)]'
            )}
          >
            {positive ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
            {positive ? '+' : ''}{deltaPct.toFixed(1)}%
          </span>
        )}
      </div>
      <div>
        <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wide font-medium">{t(label)}</div>
        <div className="num-display text-3xl mt-1 leading-none">{value}</div>
        {deltaLabel && (
          <div className="text-xs text-[var(--muted-foreground)] mt-1">{t(deltaLabel)}</div>
        )}
      </div>
      {spark && spark.length > 1 && (
        <Sparkline data={spark} positive={positive} className="mt-auto" />
      )}
    </motion.div>
  );
}

function Sparkline({ data, positive, className }: { data: number[]; positive: boolean; className?: string }) {
  const { reducedMotion } = useMotionPrefs();
  const w = 100;
  const h = 24;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const step = w / (data.length - 1);
  const points = data.map((v, i) => `${i * step},${h - ((v - min) / range) * h}`).join(' ');
  const color = positive ? 'var(--success)' : 'var(--destructive)';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('w-full h-6', className)} preserveAspectRatio="none">
      <motion.polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
    </svg>
  );
}
