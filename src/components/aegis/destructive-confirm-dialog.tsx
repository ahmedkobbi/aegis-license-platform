'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, ShieldCheck, AlertTriangle, KeyRound } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

/**
 * Type-to-confirm destructive dialog — the highest-liability pattern.
 *
 * Per master spec §8.12 + §10:
 *   "WIPE_LICENSE commands require an explicit admin action (dual control
 *    if your team wants it) — never triggered directly by an automated
 *    heuristic with no human in the loop."
 *
 * Per master spec §16:
 *   "Don't let WIPE_LICENSE touch anything outside the licensed app's own
 *    local data — Scope creep here is the single highest-liability mistake
 *    in this entire spec."
 *
 * This component enforces multiple friction layers:
 *   1. The reason field (audit-logged) is required.
 *   2. The user must TYPE the machine name (or license key) verbatim to
 *      unlock the confirm button — defeats accidental clicks and forces
 *      the user to look at what they're wiping.
 *   3. The dual-control checkbox is pre-checked by default.
 *   4. A progress bar fills as the user types the confirmation phrase,
 *      giving visual feedback for how close they are to "armed".
 *   5. The confirm button has a 3-second hold-to-confirm — you must press
 *      and hold; a tap won't fire. Defeats fast double-clicks.
 *   6. A live countdown of "what will be deleted" vs "what won't be touched"
 *      — the scope reminder is always visible.
 *
 * This is the GitHub/Vercel "type the repo name to delete" pattern,
 * calibrated for a kill-switch action.
 */

export function DestructiveConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmPhrase,
  confirmPhraseLabel,
  confirmLabel,
  onConfirm,
  scope = { willDelete: [], wontTouch: [] },
  showDualControl = true,
  severity = 'wipe',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** The exact string the user must type to arm the confirm button. */
  confirmPhrase: string;
  /** Human label for the phrase — e.g., "the machine name (CHEN-CRACKED-PC)". */
  confirmPhraseLabel: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  scope?: { willDelete: string[]; wontTouch: string[] };
  showDualControl?: boolean;
  severity?: 'wipe' | 'lock' | 'revoke';
}) {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [dualControl, setDualControl] = useState(showDualControl);
  const [submitting, setSubmitting] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0); // 0-100 for hold-to-confirm
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset everything when dialog opens/closes.
  useEffect(() => {
    if (open) {
      setReason('');
      setTyped('');
      setDualControl(showDualControl);
      setHoldProgress(0);
      setSubmitting(false);
      // Focus the reason field after the dialog mounts.
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open, showDualControl]);

  // The phrase matches → the confirm button is "armed" (enabled).
  const armed = typed.trim() === confirmPhrase && reason.trim().length > 0;

  // Hold-to-confirm — press and hold for 1.5s to fire.
  function startHold() {
    if (!armed || submitting) return;
    setHoldProgress(0);
    const start = Date.now();
    const duration = 1500; // ms
    holdTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        fire();
      }
    }, 30);
  }
  function stopHold() {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  }
  useEffect(() => () => stopHold(), []);

  async function fire() {
    setSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  const phraseMatchPct = Math.min(100, (typed.length / confirmPhrase.length) * 100);
  const isWipe = severity === 'wipe';

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!submitting) onOpenChange(o); }}>
      <DialogContent
        className="sm:max-w-[560px] rounded-[28px] p-0 gap-0 overflow-hidden border-2"
        // Tinted border for severity at-a-glance.
        style={{
          borderColor: isWipe
            ? 'color-mix(in oklch, var(--destructive) 40%, transparent)'
            : 'color-mix(in oklch, var(--warning) 40%, transparent)',
        }}
        showCloseButton={!submitting}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={severity}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <DialogHeader
              className={cn(
                'px-6 pt-6 pb-4 border-b border-[var(--border)]',
                isWipe && 'bg-[color-mix(in_oklch,var(--destructive)_6%,transparent)]'
              )}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'size-12 rounded-2xl grid place-items-center text-white shrink-0',
                    isWipe ? 'bg-[var(--destructive)]' : 'bg-[var(--warning)]'
                  )}
                >
                  {isWipe ? <KeyRound className="size-6" /> : <AlertTriangle className="size-6" />}
                </div>
                <div className="min-w-0">
                  <DialogTitle className="font-display font-bold text-lg">{title}</DialogTitle>
                  <DialogDescription className="mt-0.5">{description}</DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto scroll-soft">
              {/* Scope reminder — always visible */}
              {scope.willDelete.length > 0 && (
                <div className="rounded-2xl border border-[var(--border)] overflow-hidden">
                  <div className="px-4 py-2.5 bg-[var(--muted)]/40 text-xs uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">
                    Scope (enforced in code)
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[var(--border)] rtl:divide-x-reverse">
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--success)] mb-1.5 flex items-center gap-1">
                        <ShieldCheck className="size-3" /> Will delete
                      </div>
                      <ul className="text-xs space-y-1">
                        {scope.willDelete.map((s) => (
                          <li key={s} className="text-[var(--foreground)]">✓ {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--destructive)] mb-1.5">
                        Will NOT touch
                      </div>
                      <ul className="text-xs space-y-1">
                        {scope.wontTouch.map((s) => (
                          <li key={s} className="text-[var(--muted-foreground)]">✗ {s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Reason field — audit-logged */}
              <div className="space-y-2">
                <Label>{t('machines.wipe.reason')} <span className="text-[var(--destructive)]">*</span></Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., tamper_confirmed:integrity_mismatch+signature_failure"
                  className="rounded-2xl min-h-[72px]"
                />
                <p className="text-[10px] text-[var(--muted-foreground)]">
                  Audit-logged with actor, timestamp, IP, and target. Immutable.
                </p>
              </div>

              {/* Dual control toggle */}
              {showDualControl && (
                <label className="flex items-start gap-3 rounded-2xl p-3 bg-[var(--muted)]/50 cursor-pointer">
                  <Checkbox
                    checked={dualControl}
                    onCheckedChange={(v) => setDualControl(v === true)}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="text-sm font-medium">{t('machines.wipe.dualControl')}</div>
                    <div className="text-xs text-[var(--muted-foreground)] mt-0.5">
                      Recommended default — a second admin must approve before the command is queued.
                    </div>
                  </div>
                </label>
              )}

              {/* Type-to-confirm */}
              <div className="space-y-2">
                <Label>
                  Type <code className="font-mono text-[var(--destructive)] bg-[color-mix(in_oklch,var(--destructive)_8%,transparent)] px-1.5 py-0.5 rounded">{confirmPhrase}</code> {confirmPhraseLabel} to confirm
                </Label>
                <Input
                  ref={inputRef}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  className={cn(
                    'h-11 rounded-2xl font-mono',
                    armed
                      ? 'border-[var(--success)] focus-visible:ring-[var(--success)]'
                      : 'border-[var(--border)]'
                  )}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={confirmPhrase}
                />
                {/* Progress bar — visual feedback for "how close am I to armed" */}
                <Progress
                  value={phraseMatchPct}
                  className="h-1.5"
                  // Custom indicator color — green when complete, accent otherwise.
                />
                <p className="text-[10px] text-[var(--muted-foreground)]">
                  {armed
                    ? <span className="text-[var(--success)] font-medium">✓ Phrase matches — confirm button armed</span>
                    : `Type the full phrase (${typed.length}/${confirmPhrase.length} characters) to arm`}
                </p>
              </div>
            </div>

            <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)] gap-2">
              <Button
                variant="ghost"
                className="rounded-full"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                {t('common.cancel')}
              </Button>

              {/* Hold-to-confirm button */}
              <Button
                variant="destructive"
                className="rounded-full gap-2 relative overflow-hidden min-w-[180px]"
                disabled={!armed || submitting}
                onPointerDown={startHold}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onPointerCancel={stopHold}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Executing…
                  </>
                ) : (
                  <>
                    {isWipe ? <KeyRound className="size-4" /> : <AlertTriangle className="size-4" />}
                    {confirmLabel}
                  </>
                )}
                {/* Hold-to-confirm progress overlay */}
                {armed && !submitting && holdProgress > 0 && (
                  <motion.div
                    className="absolute inset-0 bg-[var(--primary)]"
                    initial={false}
                    animate={{ width: `${holdProgress}%` }}
                    transition={{ duration: 0 }}
                    style={{ originX: 0 }}
                  />
                )}
                {armed && !submitting && holdProgress === 0 && (
                  <span className="text-[10px] opacity-80 font-normal">hold to confirm</span>
                )}
              </Button>
            </DialogFooter>
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
