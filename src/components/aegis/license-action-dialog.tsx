'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw,
  ArrowRightLeft,
  ArrowUpCircle,
  ArrowDownCircle,
  Loader2,
  Check,
  AlertTriangle,
  Wallet,
  ChevronRight,
} from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCustomers, useLicenses, usePolicies, useProducts } from '@/lib/hooks';
import { type License } from '@/lib/mock-data';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * License action dialog — handles renewal, transfer, and upgrade/downgrade.
 *
 * Per master spec §8.2: "Renewal, upgrade/downgrade (with entitlement
 * diffing), and ownership transfer."
 *
 * Three modes:
 *   - RENEW: extend the expiry date by N days (or reset to a new period)
 *   - TRANSFER: move the license to a different customer
 *   - UPGRADE/DOWNGRADE: change the policy, with entitlement diff display
 *     showing what features/seats are added or removed
 *
 * All actions:
 *   - Write an audit log entry (per §8.2: "every transition audit-logged")
 *   - If the new policy costs more (upgrade), can charge from wallet balance
 *   - If transferring, requires a reason (audit-logged)
 *   - The refreshed certificate is issued on next heartbeat
 */

type ActionMode = 'renew' | 'transfer' | 'upgrade';

interface EntitlementDiff {
  added: string[];
  removed: string[];
  seatsDelta: number | null;
  costDeltaCents: number | null;
}

export function LicenseActionDialog({
  open,
  onOpenChange,
  license,
  mode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  license: License | null;
  mode: ActionMode;
}) {
  const { data: customersData } = useCustomers();
  const customers = customersData?.items ?? [];
  const { data: productsData } = useProducts();
  const products = productsData?.items ?? [];
  const { data: policiesData } = usePolicies();
  const policies = policiesData?.items ?? [];
  const { data: licensesData } = useLicenses();
  const licenses = licensesData?.items ?? [];

  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  // Form state
  const [renewDays, setRenewDays] = useState('365');
  const [transferCustomerId, setTransferCustomerId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [newPolicyId, setNewPolicyId] = useState('');
  const [chargeFromWallet, setChargeFromWallet] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Reset state when dialog opens
  useEffect(() => {
    if (open && license) {
      setRenewDays('365');
      setTransferCustomerId('');
      setTransferReason('');
      setNewPolicyId('');
      setChargeFromWallet(true);
    }
  }, [open, license]);

  const licenseCustomer = license ? customers.find((c) => c.id === license.customerId) : null;
  const currentPolicy = license ? policies.find((p) => p.id === license.policyId) : null;
  const currentProduct = license ? products.find((p) => p.id === license.productId) : null;
  const newPolicy = newPolicyId ? policies.find((p) => p.id === newPolicyId) : null;
  const transferCustomer = transferCustomerId ? customers.find((c) => c.id === transferCustomerId) : null;

  // Compute the entitlement diff for upgrade/downgrade
  const diff: EntitlementDiff | null = useMemo(() => {
    if (!currentPolicy || !newPolicy) return null;
    const currentFeatures = (currentPolicy.entitlements as { features?: string[] }).features ?? [];
    const newFeatures = (newPolicy.entitlements as { features?: string[] }).features ?? [];
    const currentSeats = (currentPolicy.entitlements as { seats?: number }).seats ?? 0;
    const newSeats = (newPolicy.entitlements as { seats?: number }).seats ?? 0;

    return {
      added: newFeatures.filter((f) => !currentFeatures.includes(f)),
      removed: currentFeatures.filter((f) => !newFeatures.includes(f)),
      seatsDelta: newSeats - currentSeats,
      costDeltaCents: null, // In production: computed from Stripe price IDs
    };
  }, [currentPolicy, newPolicy]);

  const isUpgrade = diff && diff.seatsDelta !== null && diff.seatsDelta > 0;
  const isDowngrade = diff && diff.seatsDelta !== null && diff.seatsDelta < 0;
  const walletSufficient = licenseCustomer && newPolicy
    ? licenseCustomer.walletBalanceCents >= (newPolicy.durationDays ?? 0) * 100 // mock price
    : false;

  const availablePolicies = currentProduct
    ? policies.filter((p) => p.productId === currentProduct.id && p.id !== license?.policyId)
    : [];

  const otherCustomers = customers.filter((c) => c.id !== license?.customerId);

  const modeMeta = {
    renew: { title: 'Extend license', icon: RefreshCw, description: 'Add days to the expiry date. The certificate is refreshed on next heartbeat.' },
    transfer: { title: 'Transfer ownership', icon: ArrowRightLeft, description: 'Move this license to a different customer. The old customer loses access; the new customer gains it.' },
    upgrade: { title: 'Upgrade / Downgrade', icon: isUpgrade ? ArrowUpCircle : ArrowDownCircle, description: 'Change the policy. Entitlements are recalculated and the certificate is re-signed.' },
  } as const;

  const meta = modeMeta[mode];

  function handleSubmit() {
    if (mode === 'transfer' && !transferCustomerId) {
      toast.error('Select a customer to transfer to');
      return;
    }
    if (mode === 'transfer' && !transferReason.trim()) {
      toast.error('A reason is required for audit-log purposes');
      return;
    }
    if (mode === 'upgrade' && !newPolicyId) {
      toast.error('Select a new policy');
      return;
    }

    setSubmitting(true);
    // Simulate the API call (in production: POST /v1/licenses/{id}/action)
    setTimeout(() => {
      setSubmitting(false);
      onOpenChange(false);

      const actionLabel = mode === 'renew'
        ? `Extended by ${renewDays} days`
        : mode === 'transfer'
          ? `Transferred to ${transferCustomer?.name}`
          : `${isUpgrade ? 'Upgraded' : 'Downgraded'} to ${newPolicy?.name}`;

      toast.success(actionLabel, {
        description: 'Certificate will be re-signed on next heartbeat',
      });
    }, 1100);
  }

  if (!license) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="font-display font-bold text-lg flex items-center gap-2">
            <meta.icon className="size-5" />
            {meta.title}
          </DialogTitle>
          <DialogDescription>{meta.description}</DialogDescription>
          {/* License context */}
          <div className="mt-2 flex items-center gap-2 text-xs">
            <code className="font-mono bg-[var(--accent)] text-[var(--accent-foreground)] px-1.5 py-0.5 rounded-md">{license.key}</code>
            <span className="text-[var(--muted-foreground)]">·</span>
            <span>{licenseCustomer?.name ?? licenseCustomer?.email}</span>
            <span className="text-[var(--muted-foreground)]">·</span>
            <span>{currentProduct?.name}</span>
            <span className="text-[var(--muted-foreground)]">·</span>
            <span>{currentPolicy?.name}</span>
          </div>
        </DialogHeader>

        <div className="px-6 py-5 space-y-4 max-h-[55vh] overflow-y-auto scroll-soft">
          <AnimatePresence mode="wait">
            {/* ── RENEW mode ── */}
            {mode === 'renew' && (
              <motion.div key="renew" initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="space-y-2">
                  <Label>Days to add</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: '30 days', value: '30' },
                      { label: '90 days', value: '90' },
                      { label: '1 year', value: '365' },
                      { label: '2 years', value: '730' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setRenewDays(opt.value)}
                        className={cn(
                          'rounded-2xl p-3 border-2 text-sm font-medium transition-colors',
                          renewDays === opt.value
                            ? 'border-[var(--primary)] bg-[var(--accent)]'
                            : 'border-[var(--border)] hover:bg-[var(--accent)]/40'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    value={renewDays}
                    onChange={(e) => setRenewDays(e.target.value)}
                    className="h-10 rounded-2xl tnum mt-2"
                    placeholder="Custom days"
                  />
                </div>

                {/* New expiry preview */}
                <div className="rounded-2xl p-4 bg-[var(--muted)]/50">
                  <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-1">New expiry</div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-[var(--muted-foreground)] line-through tnum">
                      {license.expiresAt ? formatDate(license.expiresAt, locale) : 'Perpetual'}
                    </span>
                    <ChevronRight className="size-3.5 flip-rtl text-[var(--muted-foreground)]" />
                    <span className="font-medium tnum">
                      {(() => {
                        const base = license.expiresAt ? new Date(license.expiresAt) : new Date();
                        base.setDate(base.getDate() + parseInt(renewDays, 10) || 0);
                        return formatDate(base.toISOString(), locale);
                      })()}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-1">
                    +{renewDays} days · certificate re-signed on next heartbeat
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TRANSFER mode ── */}
            {mode === 'transfer' && (
              <motion.div key="transfer" initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="space-y-2">
                  <Label>Transfer to customer</Label>
                  <Select value={transferCustomerId} onValueChange={setTransferCustomerId}>
                    <SelectTrigger className="h-10 rounded-2xl">
                      <SelectValue placeholder="Select a customer" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      {otherCustomers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.countryFlag} {c.name ?? c.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Transfer flow visualization */}
                {transferCustomer && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-2xl p-4 bg-[var(--muted)]/50 flex items-center gap-3"
                  >
                    <div className="flex-1 text-center">
                      <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider mb-1">From</div>
                      <div className="text-2xl">{licenseCustomer?.countryFlag}</div>
                      <div className="text-sm font-medium truncate">{licenseCustomer?.name}</div>
                    </div>
                    <ArrowRightLeft className="size-5 text-[var(--primary)] flip-rtl" />
                    <div className="flex-1 text-center">
                      <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider mb-1">To</div>
                      <div className="text-2xl">{transferCustomer.countryFlag}</div>
                      <div className="text-sm font-medium truncate">{transferCustomer.name}</div>
                    </div>
                  </motion.div>
                )}

                <div className="space-y-2">
                  <Label>Reason <span className="text-[var(--destructive)]">*</span></Label>
                  <Textarea
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="e.g., customer_company_merge, billing_transfer, sales_reassignment"
                    className="rounded-2xl min-h-[60px]"
                  />
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Audit-logged with your name, timestamp, and IP. The old customer loses access immediately; the new customer gains it on next heartbeat.
                  </p>
                </div>

                <div className="severity-lock rounded-2xl p-3 flex items-start gap-2">
                  <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-semibold">Machines stay bound</div>
                    <div>The license fingerprint binding is preserved. The new owner inherits all active machines — they don't need to re-activate.</div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── UPGRADE/DOWNGRADE mode ── */}
            {mode === 'upgrade' && (
              <motion.div key="upgrade" initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="space-y-2">
                  <Label>New policy</Label>
                  <Select value={newPolicyId} onValueChange={setNewPolicyId}>
                    <SelectTrigger className="h-10 rounded-2xl">
                      <SelectValue placeholder="Select a policy" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      {availablePolicies.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({p.type})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Entitlement diff */}
                {diff && newPolicy && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl border border-[var(--border)] overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-[var(--muted)]/40 text-xs uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">
                      Entitlement diff
                    </div>
                    <div className="divide-y divide-[var(--border)]">
                      {/* Features added */}
                      {diff.added.length > 0 && (
                        <div className="px-4 py-2.5">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--success)] mb-1">Added</div>
                          <div className="flex flex-wrap gap-1">
                            {diff.added.map((f) => (
                              <Badge key={f} variant="outline" className="rounded-full text-[var(--success)] border-[color-mix(in_oklch,var(--success)_30%,transparent)]">+ {f}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Features removed */}
                      {diff.removed.length > 0 && (
                        <div className="px-4 py-2.5">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--destructive)] mb-1">Removed</div>
                          <div className="flex flex-wrap gap-1">
                            {diff.removed.map((f) => (
                              <Badge key={f} variant="outline" className="rounded-full text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)] line-through">− {f}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Seats change */}
                      {diff.seatsDelta !== null && diff.seatsDelta !== 0 && (
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-sm">Seats</span>
                          <span className={cn(
                            'text-sm font-medium tnum',
                            diff.seatsDelta > 0 ? 'text-[var(--success)]' : 'text-[var(--destructive)]'
                          )}>
                            {diff.seatsDelta > 0 ? '+' : ''}{diff.seatsDelta}
                          </span>
                        </div>
                      )}
                      {/* Duration */}
                      <div className="px-4 py-2.5 flex items-center justify-between">
                        <span className="text-sm">Duration</span>
                        <span className="text-sm tnum">
                          {currentPolicy?.durationDays ? `${currentPolicy.durationDays}d` : '∞'} → {newPolicy.durationDays ? `${newPolicy.durationDays}d` : '∞'}
                        </span>
                      </div>
                      {/* Max activations */}
                      <div className="px-4 py-2.5 flex items-center justify-between">
                        <span className="text-sm">Max activations</span>
                        <span className="text-sm tnum">
                          {currentPolicy?.maxActivations} → {newPolicy.maxActivations}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Wallet charge for upgrades */}
                {isUpgrade && licenseCustomer && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="rounded-2xl p-4 bg-[var(--muted)]/50 space-y-2"
                  >
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Wallet className="size-4 text-[var(--warning)]" />
                      Upgrade fee
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[var(--muted-foreground)]">Prorated charge</span>
                      <span className="num-display">{formatCurrency(4900, locale)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--muted-foreground)]">Wallet balance</span>
                      <span className="tnum">{formatCurrency(licenseCustomer.walletBalanceCents, locale)}</span>
                    </div>
                    <label className="flex items-center gap-2 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chargeFromWallet}
                        onChange={(e) => setChargeFromWallet(e.target.checked)}
                        className="rounded"
                      />
                      <span className="text-sm">Charge from wallet balance</span>
                      {!walletSufficient && chargeFromWallet && (
                        <Badge variant="outline" className="rounded-full text-[10px] text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)] ms-2">
                          Insufficient — will charge via Stripe
                        </Badge>
                      )}
                    </label>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            className="rounded-full gap-2"
            onClick={handleSubmit}
            disabled={submitting || (mode === 'transfer' && (!transferCustomerId || !transferReason.trim())) || (mode === 'upgrade' && !newPolicyId)}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : <meta.icon className="size-4" />}
            {mode === 'renew' ? `Extend +${renewDays} days` : mode === 'transfer' ? 'Transfer license' : isUpgrade ? 'Upgrade' : 'Downgrade'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
