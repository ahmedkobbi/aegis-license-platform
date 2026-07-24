'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Heart, TrendingDown, AlertCircle, CheckCircle2, Activity, Brain, ArrowRight } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
// Health scores + churn predictions are fetched via API hooks (TanStack Query)
// The computation functions are server-side only (src/lib/health-score.ts).
// API hooks — in production these replace the direct computation imports.
import { useHealthScores, useChurnPredictions } from '@/lib/hooks';
import { formatCurrency, formatNumber } from '@/lib/format';
import { SkeletonStatGrid, SkeletonPanel } from './skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Tab = 'health' | 'churn';

export function CustomerIntelligenceView() {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [tab, setTab] = useState<Tab>('health');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const id = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(id);
  }, [tab]);

  const { data: healthScores } = useHealthScores();
  const { data: churnPredictions } = useChurnPredictions();

  const healthyCount = healthScores.filter((h) => h.state === 'healthy').length;
  const atRiskCount = healthScores.filter((h) => h.state === 'at_risk').length;
  const criticalCount = healthScores.filter((h) => h.state === 'critical').length;
  const highChurnCustomers = churnPredictions.filter((c) => c.riskLevel === 'high').length;
  const totalMrrAtRisk = churnPredictions
    .filter((c) => c.riskLevel !== 'low')
    .reduce((sum, c) => sum + c.estimatedMrrAtRisk, 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonStatGrid />
        <SkeletonPanel />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Tab switcher */}
      <div className="flex gap-2">
        <Button
          variant={tab === 'health' ? 'default' : 'outline'}
          className="rounded-full gap-2"
          onClick={() => setTab('health')}
        >
          <Heart className="size-4" /> Health Scores
        </Button>
        <Button
          variant={tab === 'churn' ? 'default' : 'outline'}
          className="rounded-full gap-2"
          onClick={() => setTab('churn')}
        >
          <Brain className="size-4" /> Churn Prediction
        </Button>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="surface-card p-4">
          <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">🟢 Healthy</div>
          <div className="num-display text-2xl text-[var(--success)]">{healthyCount}</div>
        </div>
        <div className="surface-card p-4">
          <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">🟡 At Risk</div>
          <div className="num-display text-2xl text-[var(--warning)]">{atRiskCount}</div>
        </div>
        <div className="surface-card p-4">
          <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">🔴 Critical</div>
          <div className="num-display text-2xl text-[var(--destructive)]">{criticalCount}</div>
        </div>
        <div className="surface-card p-4">
          <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">MRR at Risk</div>
          <div className="num-display text-2xl text-[var(--destructive)]">{formatCurrency(totalMrrAtRisk, locale).replace(/\.00$/, '')}</div>
        </div>
      </div>

      {/* Content */}
      {tab === 'health' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {healthScores
            .sort((a, b) => a.score - b.score)
            .map((h, i) => (
              <motion.div
                key={h.customerId}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className="surface-card p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{h.flag}</span>
                    <div>
                      <div className="font-medium text-sm">{h.customerName}</div>
                      <div className="text-xs text-[var(--muted-foreground)] capitalize">{h.plan} plan</div>
                    </div>
                  </div>
                  <div className="text-end">
                    <div className={cn(
                      'num-display text-2xl',
                      h.state === 'healthy' && 'text-[var(--success)]',
                      h.state === 'at_risk' && 'text-[var(--warning)]',
                      h.state === 'critical' && 'text-[var(--destructive)]',
                    )}>{h.score}</div>
                    <div className={cn(
                      'text-[10px] uppercase font-medium',
                      h.state === 'healthy' && 'text-[var(--success)]',
                      h.state === 'at_risk' && 'text-[var(--warning)]',
                      h.state === 'critical' && 'text-[var(--destructive)]',
                    )}>{h.state.replace('_', ' ')}</div>
                  </div>
                </div>

                {/* Factor breakdown */}
                <div className="space-y-1.5">
                  {h.factors.map((f) => (
                    <div key={f.label} className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--muted-foreground)] w-32 truncate">{f.label}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-[var(--muted)] overflow-hidden">
                        <div
                          className={cn('h-full rounded-full',
                            f.value >= 70 ? 'bg-[var(--success)]' : f.value >= 40 ? 'bg-[var(--warning)]' : 'bg-[var(--destructive)]')}
                          style={{ width: `${f.value}%` }}
                        />
                      </div>
                      <span className="tnum w-8 text-end">{f.value}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 pt-2 border-t border-[var(--border)] flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                  <AlertCircle className="size-3.5" />
                  {h.recommendation}
                </div>
              </motion.div>
            ))}
        </div>
      ) : (
        <div className="space-y-3">
          {churnPredictions
            .sort((a, b) => b.churnProbability - a.churnProbability)
            .filter((c) => c.riskLevel !== 'low')
            .map((c, i) => (
              <motion.div
                key={c.customerId}
                initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                className={cn(
                  'surface-card p-4 flex items-center gap-4',
                  c.riskLevel === 'high' && 'border-2 border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]'
                )}
              >
                <span className="text-2xl">{c.flag}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{c.customerName}</div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {c.topRiskFactors.filter((f) => f.contribution > 0).map((f) => (
                      <Badge key={f.factor} variant="outline" className="rounded-full text-[10px] gap-1">
                        {f.factor}: +{f.contribution}%
                      </Badge>
                    ))}
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-1">{c.recommendedAction}</div>
                </div>
                <div className="text-end shrink-0">
                  <div className={cn(
                    'num-display text-2xl',
                    c.riskLevel === 'high' && 'text-[var(--destructive)]',
                    c.riskLevel === 'medium' && 'text-[var(--warning)]',
                  )}>{c.churnProbability}%</div>
                  <div className="text-[10px] uppercase text-[var(--muted-foreground)]">churn risk</div>
                  <div className="text-xs text-[var(--destructive)] tnum mt-1">{formatCurrency(c.estimatedMrrAtRisk, locale).replace(/\.00$/, '')}/mo at risk</div>
                </div>
              </motion.div>
            ))}
          {churnPredictions.filter((c) => c.riskLevel !== 'low').length === 0 && (
            <div className="surface-card py-12 text-center text-[var(--muted-foreground)]">
              <CheckCircle2 className="size-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No customers at risk of churning</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
