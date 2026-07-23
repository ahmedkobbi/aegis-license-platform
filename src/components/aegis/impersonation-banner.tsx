'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserCog, Clock, X, AlertTriangle } from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import { useMotionPrefs } from './motion-provider';
import { useCustomers } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Impersonation countdown banner — per master spec §8.5:
 *   "Support impersonation ('view as customer') — strictly time-boxed and
 *    itself audit-logged."
 *
 * When an admin enters the customer portal via impersonation, this banner
 * appears at the top of the screen with:
 *   - Who is impersonating whom
 *   - A live countdown timer (default 15 minutes)
 *   - An "End session" button to exit early
 *   - Auto-revert when the timer hits zero
 *   - An audit log entry on start AND end (per §8.5 + §8.9) — via POST /api/v1/audit
 *
 * The banner is intentionally high-contrast and non-dismissible — the
 * admin must always know they're in an impersonated session.
 */

const DEFAULT_DURATION_SEC = 15 * 60; // 15 minutes

export function ImpersonationBanner() {
  const { mode, portalCustomerId, exitPortal } = useAppStore();
  const { reducedMotion } = useMotionPrefs();
  const [remainingSec, setRemainingSec] = useState(DEFAULT_DURATION_SEC);

  // Fetch the impersonated customer from the API (not mock data).
  const { data: customerData } = useCustomers({ q: portalCustomerId ?? undefined, page: 1, limit: 1 });
  const customer = portalCustomerId
    ? (customerData?.items ?? []).find((c) => c.id === portalCustomerId) ?? null
    : null;

  // Log impersonation start via the audit API (fire-and-forget).
  useEffect(() => {
    if (mode === 'portal' && portalCustomerId && customer) {
      fetch('/api/v1/audit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'customer.impersonate',
          targetType: 'Customer',
          targetId: portalCustomerId,
          targetLabel: customer.name ?? customer.email,
          metadata: {
            duration_minutes: DEFAULT_DURATION_SEC / 60,
            reason: 'support_assist',
            autoRevert: true,
          },
        }),
      }).catch(() => {/* fire-and-forget */});
    }
  }, [mode, portalCustomerId, customer]);

  // Countdown timer.
  useEffect(() => {
    if (mode !== 'portal' || !portalCustomerId) {
      setRemainingSec(DEFAULT_DURATION_SEC);
      return;
    }
    const id = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          // Auto-revert — log the end via the audit API + exit.
          if (customer) {
            fetch('/api/v1/audit', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                action: 'customer.impersonate_end',
                targetType: 'Customer',
                targetId: portalCustomerId,
                targetLabel: customer.name ?? customer.email,
                metadata: { reason: 'auto_revert_timer_expired' },
              }),
            }).catch(() => {/* fire-and-forget */});
          }
          toast.warning('Impersonation session expired', {
            description: 'Auto-reverted to admin dashboard after 15 minutes',
          });
          exitPortal();
          return DEFAULT_DURATION_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [mode, portalCustomerId, customer, exitPortal]);

  const handleEnd = useCallback(() => {
    if (customer && portalCustomerId) {
      fetch('/api/v1/audit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'customer.impersonate_end',
          targetType: 'Customer',
          targetId: portalCustomerId,
          targetLabel: customer.name ?? customer.email,
          metadata: { reason: 'manual_end' },
        }),
      }).catch(() => {/* fire-and-forget */});
    }
    toast.success('Impersonation session ended');
    exitPortal();
  }, [customer, portalCustomerId, exitPortal]);

  if (mode !== 'portal' || !customer) return null;

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const isWarning = remainingSec < 60; // <1 min = red
  const isCaution = remainingSec < 300; // <5 min = orange

  return (
    <AnimatePresence>
      <motion.div
        initial={reducedMotion ? false : { y: -60 }}
        animate={{ y: 0 }}
        exit={{ y: -60 }}
        transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
        className={cn(
          'fixed top-0 inset-x-0 z-50 px-4 py-2.5 flex items-center gap-3 text-sm shadow-lg',
          isWarning
            ? 'bg-[var(--destructive)] text-white'
            : isCaution
              ? 'bg-[var(--warning)] text-white'
              : 'bg-[var(--primary)] text-white'
        )}
        role="alert"
        aria-live="assertive"
      >
        <UserCog className="size-4 shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="font-medium">
            Impersonating {customer.name ?? customer.email}
          </span>
          <span className="opacity-80 ms-2 hidden sm:inline">
            · Every action is audit-logged · Session auto-reverts when the timer expires
          </span>
        </div>

        {/* Countdown */}
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <Clock className="size-3.5" />
          <span className={cn(isWarning && 'animate-pulse font-bold')}>
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </span>
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="rounded-full gap-2 h-8 text-white hover:bg-white/20 hover:text-white"
          onClick={handleEnd}
        >
          <X className="size-3.5" />
          <span className="hidden sm:inline">End session</span>
        </Button>
      </motion.div>
    </AnimatePresence>
  );
}
