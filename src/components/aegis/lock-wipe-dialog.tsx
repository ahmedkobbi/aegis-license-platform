'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Eraser, Loader2, ShieldCheck, AlertTriangle, UserCheck } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useMachines } from '@/lib/hooks';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export function LockWipeDialog({
  open,
  onOpenChange,
  machineId,
  type,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  machineId: string | null;
  type: 'LOCK' | 'WIPE_LICENSE';
}) {
  const { data: machinesData } = useMachines();
  const machines = machinesData?.items ?? [];

  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [reason, setReason] = useState('');
  const [dualControl, setDualControl] = useState(type === 'WIPE_LICENSE');
  const [submitting, setSubmitting] = useState(false);

  const machine = machineId ? machines.find((m) => m.id === machineId) : null;
  const isWipe = type === 'WIPE_LICENSE';

  function handleSubmit() {
    if (!reason.trim()) {
      toast.error(`${t('common.reason')} required`);
      return;
    }
    setSubmitting(true);
    // Call the real API: POST /api/v1/admin/machines/:machineId/commands
    fetch(`/api/v1/admin/machines/${machineId}/commands`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ type, reason, requiresDualControl: dualControl }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error?.message ?? `HTTP ${res.status}`);
        }
        return res.json();
      })
      .then(() => {
        setSubmitting(false);
        onOpenChange(false);
        setReason('');
        if (isWipe) {
          toast.success('WIPE_LICENSE issued', {
            description: dualControl ? 'Awaiting second admin approval' : 'Command queued for next heartbeat',
          });
        } else {
          toast.success('LOCK issued', { description: 'Command queued for next heartbeat' });
        }
      })
      .catch((e) => {
        setSubmitting(false);
        toast.error('Failed to issue command', { description: (e as Error).message });
      });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={type}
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
                    'size-12 rounded-2xl grid place-items-center text-white',
                    isWipe ? 'bg-[var(--destructive)]' : 'bg-[var(--warning)]'
                  )}
                >
                  {isWipe ? <Eraser className="size-6" /> : <Lock className="size-6" />}
                </div>
                <div>
                  <DialogTitle className="font-display font-bold text-lg">
                    {isWipe ? t('machines.wipe.title') : t('machines.lock.title')}
                  </DialogTitle>
                  <DialogDescription>
                    {machine?.name} · {machine?.countryFlag} {machine?.country}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
                {isWipe ? t('machines.wipe.subtitle') : t('machines.lock.subtitle')}
              </p>

              {isWipe && (
                <div className="severity-wipe rounded-2xl p-4 flex items-start gap-3">
                  <AlertTriangle className="size-5 shrink-0 mt-0.5" />
                  <div className="text-sm leading-relaxed">{t('machines.wipe.warning')}</div>
                </div>
              )}

              <div className="space-y-2">
                <Label>{t(isWipe ? 'machines.wipe.reason' : 'machines.lock.reason')}</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={isWipe ? 'e.g., tamper_confirmed:integrity_mismatch+signature_failure' : 'e.g., payment_failed'}
                  className="rounded-2xl min-h-[80px]"
                />
              </div>

              {isWipe && (
                <label className="flex items-start gap-3 rounded-2xl p-3 bg-[var(--muted)]/50 cursor-pointer">
                  <Checkbox
                    checked={dualControl}
                    onCheckedChange={(v) => setDualControl(v === true)}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="text-sm font-medium flex items-center gap-2">
                      <UserCheck className="size-4" />
                      {t('machines.wipe.dualControl')}
                    </div>
                    <div className="text-xs text-[var(--muted-foreground)] mt-0.5">
                      Recommended default — a second admin must approve before the command is queued.
                    </div>
                  </div>
                </label>
              )}

              {/* Scope reminder — what gets touched and what doesn't */}
              {isWipe && (
                <div className="rounded-2xl border border-[var(--border)] p-3 text-xs">
                  <div className="font-semibold mb-1.5 flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5 text-[var(--success)]" />
                    Scope (enforced in code, not just policy)
                  </div>
                  <ul className="space-y-1 text-[var(--muted-foreground)]">
                    <li>✓ Deletes local license certificate</li>
                    <li>✓ Clears cached tokens (safeStorage)</li>
                    <li>✓ Resets local license config</li>
                    <li className="text-[var(--destructive)]">✗ Never touches user documents</li>
                    <li className="text-[var(--destructive)]">✗ Never touches other applications</li>
                    <li className="text-[var(--destructive)]">✗ Never makes OS-level changes</li>
                  </ul>
                </div>
              )}
            </div>

            <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
              <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant={isWipe ? 'destructive' : 'default'}
                className="rounded-full gap-2"
                onClick={handleSubmit}
                disabled={submitting || !reason.trim()}
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : isWipe ? (
                  <Eraser className="size-4" />
                ) : (
                  <Lock className="size-4" />
                )}
                {isWipe ? t('machines.wipe.confirm') : t('machines.lock.confirm')}
              </Button>
            </DialogFooter>
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
