'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  Ban,
  Clock,
  Download,
  Trash2,
  X,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toastSuccess, toastWarning, toastConfirm } from './toast';

/**
 * Bulk action bar — a floating contextual bar that appears when items are
 * selected in a table. Per master spec §8.5:
 *   "Search/filter/bulk actions (bulk revoke, bulk extend)."
 *
 * Patterns:
 *   - Slides up from the bottom on selection (Framer Motion spring)
 *   - Shows count + bulk actions
 *   - "Select all" toggle for the current view
 *   - Each action asks for confirmation before applying to N items
 *   - "Clear selection" dismisses the bar
 */

export interface BulkAction {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  variant?: 'default' | 'destructive' | 'warning';
  onRun: (selectedIds: string[]) => void | Promise<void>;
  /** If true, shows a confirm dialog before running (for destructive actions). */
  confirm?: boolean;
  confirmMessage?: (count: number) => string;
}

export function BulkActionBar({
  selectedIds,
  totalInView,
  onSelectAll,
  onClearSelection,
  actions,
  itemName = 'item',
}: {
  selectedIds: string[];
  totalInView: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  actions: BulkAction[];
  itemName?: string;
}) {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const open = selectedIds.length > 0;
  const allSelected = selectedIds.length === totalInView && totalInView > 0;

  function handleAction(action: BulkAction) {
    if (action.confirm) {
      const msg = action.confirmMessage?.(selectedIds.length) ?? `Apply ${action.label} to ${selectedIds.length} ${itemName}s?`;
      toastConfirm({
        message: msg,
        onConfirm: () => {
          action.onRun([...selectedIds]);
          onClearSelection();
        },
        confirmLabel: action.label,
      });
    } else {
      action.onRun([...selectedIds]);
      onClearSelection();
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reducedMotion ? false : { y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { y: 80, opacity: 0 }}
          transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 surface-pop px-4 py-3 flex items-center gap-3 shadow-[var(--shadow-pop)]"
          role="region"
          aria-label="Bulk actions"
        >
          {/* Selection count + select all */}
          <div className="flex items-center gap-2 pe-3 border-e border-[var(--border)]">
            <button
              onClick={allSelected ? onClearSelection : onSelectAll}
              className="flex items-center gap-2 text-sm font-medium hover:text-[var(--primary)] transition-colors"
            >
              {allSelected ? <CheckSquare className="size-4 text-[var(--primary)]" /> : <Square className="size-4" />}
              <span className="num-display text-base">{selectedIds.length}</span>
              <span className="text-[var(--muted-foreground)]">/ {totalInView}</span>
            </button>
            <button
              onClick={onClearSelection}
              className="size-7 rounded-full grid place-items-center hover:bg-[var(--accent)] text-[var(--muted-foreground)]"
              aria-label="Clear selection"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5">
            {actions.map((action) => (
              <Button
                key={action.id}
                variant="ghost"
                size="sm"
                className={cn(
                  'rounded-full gap-2 h-9',
                  action.variant === 'destructive' && 'text-[var(--destructive)] hover:bg-[color-mix(in_oklch,var(--destructive)_10%,transparent)]',
                  action.variant === 'warning' && 'text-[var(--warning)] hover:bg-[color-mix(in_oklch,var(--warning)_10%,transparent)]'
                )}
                onClick={() => handleAction(action)}
              >
                <action.icon className="size-3.5" />
                <span className="hidden sm:inline">{action.label}</span>
              </Button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Default bulk actions for the licenses view ──────────────────────────

export function useLicenseBulkActions(
  run: (action: string, ids: string[]) => void,
) {
  return [
    {
      id: 'extend',
      label: 'Extend',
      icon: Clock,
      variant: 'warning' as const,
      onRun: (ids: string[]) => {
        run('extend', ids);
        toastSuccess(`Extended ${ids.length} licenses`, { description: '+14 days each' });
      },
    },
    {
      id: 'export',
      label: 'Export',
      icon: Download,
      onRun: (ids: string[]) => {
        run('export', ids);
        toastSuccess(`Exported ${ids.length} licenses`, { description: 'CSV downloaded' });
      },
    },
    {
      id: 'revoke',
      label: 'Revoke',
      icon: Ban,
      variant: 'destructive' as const,
      confirm: true,
      confirmMessage: (n: number) => `Revoke ${n} licenses? This takes effect on each machine's next heartbeat.`,
      onRun: (ids: string[]) => {
        run('revoke', ids);
        toastWarning(`Revoked ${ids.length} licenses`, { description: 'Effective on next heartbeat' });
      },
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: Trash2,
      variant: 'destructive' as const,
      confirm: true,
      confirmMessage: (n: number) => `Permanently delete ${n} licenses? This cannot be undone.`,
      onRun: (ids: string[]) => {
        run('delete', ids);
        toastWarning(`Deleted ${ids.length} licenses`);
      },
    },
  ] satisfies BulkAction[];
}
