'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  Search,
  Edit3,
  RotateCcw,
  ChevronRight,
  Building2,
  User,
  KeyRound,
  Shield,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import {
  featureFlags,
  evaluateEntitlement,
  overridesForScope,
  type FeatureFlag,
  type EntitlementScope,
} from '@/lib/entitlements';
import { useCustomers, useLicenses, usePolicies, useProducts } from '@/lib/hooks';;
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Entitlement override editor — per-customer entitlement resolution tree.
 *
 * Shows the full hierarchy: ORG default → PLAN → CUSTOMER → LICENSE
 * For each flag, displays the resolved value + which scope provided it.
 * Admins can override at the CUSTOMER or LICENSE scope.
 *
 * Per master spec §8.2: entitlements JSON blob (feature flags + numeric
 * limits). This UI makes those flags dynamic + per-customer.
 */

const SCOPE_META: Record<EntitlementScope, { icon: React.ComponentType<{ className?: string }>; label: string; color: string }> = {
  ORG: { icon: Building2, label: 'Organization', color: 'var(--muted-foreground)' },
  PLAN: { icon: Layers, label: 'Plan', color: 'var(--info)' },
  CUSTOMER: { icon: User, label: 'Customer', color: 'var(--primary)' },
  LICENSE: { icon: KeyRound, label: 'License', color: 'var(--success)' },
};

export function EntitlementOverrideEditor() {

  const { data: customersData } = useCustomers();
  const customers = customersData?.items ?? [];
  const { data: licensesData } = useLicenses();
  const licenses = licensesData?.items ?? [];
  const { data: policiesData } = usePolicies();
  const policies = policiesData?.items ?? [];
  const { data: productsData } = useProducts();
  const products = productsData?.items ?? [];
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('cus_001');
  const [editingFlag, setEditingFlag] = useState<FeatureFlag | null>(null);

  const customer = customers.find((c) => c.id === selectedCustomerId);
  const customerLicenses = licenses.filter((l) => l.customerId === selectedCustomerId);

  // Evaluate all flags for this customer.
  const evaluations = useMemo(() => {
    if (!customer) return [];
    return featureFlags.map((flag) => {
      const evaluation = evaluateEntitlement(flag.key, {
        orgId: 'org_aegis_demo',
        planId: `plan_${customer.plan}`,
        customerId: customer.id,
        licenseId: customerLicenses[0]?.id,
      });
      return { flag, evaluation };
    });
  }, [customer, customerLicenses]);

  if (!customer) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Customer selector */}
      <div className="surface-card overflow-hidden lg:col-span-1">
        <div className="px-4 py-3 border-b border-[var(--border)]">
          <h3 className="font-semibold">Customer</h3>
        </div>
        <div className="px-4 py-2 border-b border-[var(--border)]">
          <Input placeholder="Search customers…" className="h-9 rounded-full bg-[var(--accent)] border-transparent" />
        </div>
        <div className="max-h-[600px] overflow-y-auto scroll-soft">
          {customers.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCustomerId(c.id)}
              className={cn(
                'w-full text-start px-4 py-3 border-b border-[var(--border)] transition-colors flex items-center gap-3',
                selectedCustomerId === c.id ? 'bg-[var(--accent)]' : 'hover:bg-[var(--accent)]/40'
              )}
            >
              <span className="text-xl">{c.countryFlag}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{c.name ?? c.email}</div>
                <div className="text-xs text-[var(--muted-foreground)] truncate">{c.email}</div>
              </div>
              <Badge variant="outline" className="rounded-full text-[10px] capitalize shrink-0">{c.plan}</Badge>
            </button>
          ))}
        </div>
      </div>

      {/* Entitlements tree */}
      <div className="surface-card lg:col-span-2 overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{customer.countryFlag}</span>
              <div>
                <h3 className="font-display font-bold text-lg">{customer.name}</h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {customer.email} · {customer.plan} plan · {customerLicenses.length} license(s)
                </p>
              </div>
            </div>
          </div>
          {/* Hierarchy breadcrumb */}
          <div className="flex items-center gap-2 mt-3 text-xs text-[var(--muted-foreground)]">
            <Building2 className="size-3.5" /> Org default
            <ChevronRight className="size-3 flip-rtl" />
            <Layers className="size-3.5" /> {customer.plan} plan
            <ChevronRight className="size-3 flip-rtl" />
            <User className="size-3.5 text-[var(--primary)]" /> {customer.name}
            {customerLicenses[0] && (
              <>
                <ChevronRight className="size-3 flip-rtl" />
                <KeyRound className="size-3.5 text-[var(--success)]" /> {customerLicenses[0].key.slice(0, 16)}…
              </>
            )}
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {evaluations.map(({ flag, evaluation }, i) => {
            const scopeMeta = SCOPE_META[evaluation.source];
            const hasOverride = evaluation.reason !== 'default';
            const isOverridden = evaluation.source === 'CUSTOMER' || evaluation.source === 'LICENSE';
            return (
              <motion.div
                key={flag.id}
                initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                className="px-5 py-3 flex items-center gap-4 hover:bg-[var(--accent)]/40"
              >
                {/* Flag info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{flag.label}</span>
                    <code className="text-[10px] font-mono text-[var(--muted-foreground)]">{flag.key}</code>
                    {flag.metered && (
                      <Badge variant="outline" className="rounded-full text-[9px]">metered</Badge>
                    )}
                  </div>
                  {hasOverride && (
                    <div className="text-xs text-[var(--muted-foreground)] mt-0.5 truncate">
                      Reason: <code className="font-mono">{evaluation.reason}</code>
                    </div>
                  )}
                  {evaluation.usage && (
                    <div className="text-xs mt-0.5">
                      <span className="tnum">{evaluation.usage.current.toLocaleString()}</span>
                      <span className="text-[var(--muted-foreground)]"> / {evaluation.usage.limit?.toLocaleString() ?? '∞'}</span>
                      {evaluation.usage.percentage !== null && (
                        <span className={cn(
                          'ms-2 font-medium',
                          evaluation.usage.state === 'exceeded' ? 'text-[var(--destructive)]' :
                          evaluation.usage.state === 'warning' ? 'text-[var(--warning)]' :
                          evaluation.usage.state === 'approaching' ? 'text-[var(--warning)]' :
                          'text-[var(--muted-foreground)]'
                        )}>
                          {evaluation.usage.percentage.toFixed(0)}%
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Resolved value */}
                <div className="shrink-0 text-end">
                  {flag.type === 'BOOLEAN' ? (
                    <div className="flex items-center gap-1.5">
                      <span className={cn('size-2 rounded-full', evaluation.value ? 'bg-[var(--success)]' : 'bg-[var(--muted-foreground)]')} />
                      <span className="text-sm font-medium">{evaluation.value ? 'On' : 'Off'}</span>
                    </div>
                  ) : (
                    <code className="font-mono text-sm font-medium num-display">{String(evaluation.value)}</code>
                  )}
                </div>

                {/* Source badge */}
                <div className="shrink-0 flex items-center gap-1.5">
                  <scopeMeta.icon className="size-3.5" style={{ color: scopeMeta.color }} />
                  <span className="text-xs text-[var(--muted-foreground)]">{scopeMeta.label}</span>
                </div>

                {/* Actions */}
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full gap-2 h-8 shrink-0"
                  onClick={() => setEditingFlag(flag)}
                >
                  {isOverridden ? <RotateCcw className="size-3.5" /> : <Edit3 className="size-3.5" />}
                  <span className="hidden xl:inline">{isOverridden ? 'Reset' : 'Override'}</span>
                </Button>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Override dialog */}
      <OverrideDialog
        flag={editingFlag}
        customerName={customer.name ?? customer.email}
        open={!!editingFlag}
        onOpenChange={(o) => !o && setEditingFlag(null)}
      />
    </div>
  );
}

function OverrideDialog({
  flag,
  customerName,
  open,
  onOpenChange,
}: {
  flag: FeatureFlag | null;
  customerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (flag) {
      setValue(String(flag.defaultValue));
      setReason('');
    }
  }, [flag, open]);

  function save() {
    if (!reason.trim()) {
      toast.error('A reason is required for audit-log purposes');
      return;
    }
    toast.success('Override saved', {
      description: `${flag?.label} = ${value} for ${customerName}`,
    });
    onOpenChange(false);
  }

  function reset() {
    toast.success('Override removed', {
      description: `${flag?.label} now inherits from the plan`,
    });
    onOpenChange(false);
  }

  if (!flag) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="font-display font-bold text-lg flex items-center gap-2">
            <Shield className="size-5" />
            Override: {flag.label}
          </DialogTitle>
          <DialogDescription>
            Override for <strong>{customerName}</strong>. Takes effect on next heartbeat.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-5 space-y-4">
          <div className="space-y-2">
            <Label>Value</Label>
            {flag.type === 'BOOLEAN' ? (
              <div className="flex items-center gap-3 h-10">
                <Switch checked={value === 'true'} onCheckedChange={(v) => setValue(v ? 'true' : 'false')} />
                <span className="text-sm font-medium">{value === 'true' ? 'Enabled' : 'Disabled'}</span>
              </div>
            ) : (
              <Input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="h-10 rounded-2xl font-mono"
                placeholder={flag.type === 'NUMERIC' ? '50' : 'standard'}
              />
            )}
          </div>

          <div className="space-y-2">
            <Label>Reason <span className="text-[var(--destructive)]">*</span></Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., sales_override, beta_access, churn_prevention"
              className="h-10 rounded-2xl"
            />
            <p className="text-xs text-[var(--muted-foreground)]">
              Audit-logged with your name, timestamp, and IP. Every override is reversible.
            </p>
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={reset}>
            <RotateCcw className="size-3.5 me-2" /> Reset to inherited
          </Button>
          <div className="flex-1" />
          <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="rounded-full gap-2" onClick={save}>
            Save override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
