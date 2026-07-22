'use client';

import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { useMotionPrefs } from './motion-provider';

/**
 * Skeleton shimmer loaders — per master spec §6.1:
 *   "Skeleton-shimmer loading states instead of bare spinners."
 *
 * Every shape matches the final layout it stands in for, so the page doesn't
 * jump when real data arrives. The shimmer animation is defined in
 * `globals.css` (`.shimmer` class) and respects `prefers-reduced-motion`.
 */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('shimmer', className)} aria-hidden />;
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('space-y-2', className)} aria-hidden>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className="h-3"
          // Last line shorter, like real paragraphs.
          style={i === lines - 1 ? { width: '60%' } : undefined}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('surface-card p-5 flex flex-col gap-3', className)} aria-hidden>
      <div className="flex items-center justify-between">
        <Skeleton className="size-10 rounded-2xl" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-3 w-20" />
    </div>
  );
}

export function SkeletonStatGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[var(--muted)]/40">
              {Array.from({ length: cols }).map((_, i) => (
                <th key={i} className="px-4 py-3">
                  <Skeleton className="h-3 w-20" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r} className="border-t border-[var(--border)]">
                {Array.from({ length: cols }).map((_, c) => (
                  <td key={c} className="px-4 py-3">
                    <Skeleton className={cn('h-4', c === 0 ? 'w-32' : 'w-20')} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SkeletonPanel({ className }: { className?: string }) {
  return (
    <div className={cn('surface-card p-5', className)} aria-hidden>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-2xl" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
      </div>
      <Skeleton className="h-[200px] w-full rounded-2xl" />
    </div>
  );
}

/**
 * Staggered fade-in for lists/tables that hydrate from skeleton → real data.
 * Each child renders with a small delay so the reveal feels alive, not jarring.
 */
export function StaggerReveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const { reducedMotion } = useMotionPrefs();
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: reducedMotion ? 0 : 0.04 } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  const { reducedMotion } = useMotionPrefs();
  return (
    <motion.div
      className={className}
      variants={{
        hidden: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 320, damping: 28 } },
      }}
    >
      {children}
    </motion.div>
  );
}
