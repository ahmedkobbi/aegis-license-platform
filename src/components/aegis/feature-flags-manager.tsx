'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Flag,
  Plus,
  Edit3,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Hash,
  List,
  Type,
  Gauge,
  Search,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import {
  featureFlags,
  overridesForFlag,
  type FeatureFlag,
  type FlagType,
  type UsagePeriod,
} from '@/lib/entitlements';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Feature Flags manager — the central registry of every entitlement flag.
 *
 * Per master spec §8.2: "Policies define: ... an `entitlements` JSON blob
 * (feature flags + numeric limits)." This UI makes that blob dynamic —
 * admins can create/edit/toggle flags without code changes or redeploys.
 *
 * Three flag types:
 *   - BOOLEAN  — on/off (e.g., "pro-export")
 *   - NUMERIC  — a number (e.g., "max-projects": 50)
 *   - ENUM     — one of a fixed set (e.g., "priority-tier": standard|priority|dedicated)
 *
 * Flags can be:
 *   - Static   — just a value, no usage tracking
 *   - Metered  — counted against a per-period limit (api-calls/month, storage-gb)
 */

const TYPE_META: Record<FlagType, { icon: React.ComponentType<{ className?: string }>; label: string; color: string }> = {
  BOOLEAN: { icon: ToggleLeft, label: 'Boolean', color: 'var(--info)' },
  NUMERIC: { icon: Hash, label: 'Numeric', color: 'var(--success)' },
  ENUM: { icon: List, label: 'Enum', color: 'var(--warning)' },
};

export function FeatureFlagsManager() {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | FlagType>('ALL');
  const [editingFlag, setEditingFlag] = useState<FeatureFlag | null>(null);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    return featureFlags.filter((f) => {
      if (typeFilter !== 'ALL' && f.type !== typeFilter) return false;
      if (query) {
        const haystack = `${f.key} ${f.label} ${f.description}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    });
  }, [query, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search flags by key, label, or description…"
            className="h-10 rounded-full bg-[var(--accent)] border-transparent ps-10"
          />
        </div>
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as 'ALL' | FlagType)}>
          <SelectTrigger className="w-[140px] h-10 rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-2xl">
            <SelectItem value="ALL">All types</SelectItem>
            <SelectItem value="BOOLEAN">Boolean</SelectItem>
            <SelectItem value="NUMERIC">Numeric</SelectItem>
            <SelectItem value="ENUM">Enum</SelectItem>
          </SelectContent>
        </Select>
        <Button className="rounded-full gap-2" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> New flag
        </Button>
      </div>

      {/* Flags grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AnimatePresence>
          {filtered.map((flag, i) => {
            const overrides = overridesForFlag(flag.key);
            const meta = TYPE_META[flag.type];
            return (
              <motion.div
                key={flag.id}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ delay: i * 0.03 }}
                className="surface-card p-5"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="size-10 rounded-2xl grid place-items-center shrink-0"
                      style={{ background: `color-mix(in oklch, ${meta.color} 14%, transparent)`, color: meta.color }}
                    >
                      <meta.icon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold leading-tight">{flag.label}</h3>
                      <code className="text-xs font-mono text-[var(--muted-foreground)]">{flag.key}</code>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {flag.metered && (
                      <Badge variant="outline" className="rounded-full text-[10px] gap-1">
                        <Gauge className="size-3" /> metered
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-full"
                      onClick={() => setEditingFlag(flag)}
                      aria-label="Edit flag"
                    >
                      <Edit3 className="size-3.5" />
                    </Button>
                  </div>
                </div>

                <p className="text-xs text-[var(--muted-foreground)] mb-3 leading-relaxed">{flag.description}</p>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">Type</div>
                    <Badge variant="outline" className="rounded-full">{meta.label}</Badge>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">Default value</div>
                    <code className="font-mono font-medium text-sm">
                      {flag.type === 'BOOLEAN' ? (
                        <span className={flag.defaultValue ? 'text-[var(--success)]' : 'text-[var(--muted-foreground)]'}>
                          {flag.defaultValue ? 'true' : 'false'}
                        </span>
                      ) : flag.type === 'NUMERIC' ? (
                        <span className="num-display">{String(flag.defaultValue)}</span>
                      ) : (
                        String(flag.defaultValue)
                      )}
                    </code>
                  </div>
                  {flag.metered && (
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">Reset</div>
                      <span className="text-sm capitalize">{(flag.resetPeriod ?? 'MONTHLY').toLowerCase()}</span>
                    </div>
                  )}
                  {flag.metered && flag.softLimitThresholds && (
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">Soft limits</div>
                      <span className="text-sm tnum">{flag.softLimitThresholds.join('%, ')}%</span>
                    </div>
                  )}
                </div>

                {/* Overrides count */}
                <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-between">
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {overrides.length} override{overrides.length !== 1 ? 's' : ''} across customers/plans
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-full gap-2 text-xs h-7"
                    onClick={() => setEditingFlag(flag)}
                  >
                    Manage →
                  </Button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Edit / create dialog */}
      <FlagEditDialog
        flag={editingFlag}
        open={!!editingFlag || creating}
        onOpenChange={(o) => { if (!o) { setEditingFlag(null); setCreating(false); } }}
      />
    </div>
  );
}

function FlagEditDialog({
  flag,
  open,
  onOpenChange,
}: {
  flag: FeatureFlag | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isCreating = !flag;
  const [key, setKey] = useState(flag?.key ?? '');
  const [label, setLabel] = useState(flag?.label ?? '');
  const [type, setType] = useState<FlagType>(flag?.type ?? 'BOOLEAN');
  const [defaultValue, setDefaultValue] = useState<string>(String(flag?.defaultValue ?? 'false'));
  const [description, setDescription] = useState(flag?.description ?? '');
  const [metered, setMetered] = useState(flag?.metered ?? false);
  const [resetPeriod, setResetPeriod] = useState<UsagePeriod>(flag?.resetPeriod ?? 'MONTHLY');

  // Reset state when the dialog opens with a different flag.
  useEffect(() => {
    setKey(flag?.key ?? '');
    setLabel(flag?.label ?? '');
    setType(flag?.type ?? 'BOOLEAN');
    setDefaultValue(String(flag?.defaultValue ?? 'false'));
    setDescription(flag?.description ?? '');
    setMetered(flag?.metered ?? false);
    setResetPeriod(flag?.resetPeriod ?? 'MONTHLY');
  }, [flag, open]);

  function save() {
    toast.success(isCreating ? 'Flag created' : 'Flag updated', {
      description: `${label} (${key})`,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="font-display font-bold text-lg flex items-center gap-2">
            <Flag className="size-5" />
            {isCreating ? 'Create feature flag' : `Edit ${flag?.label}`}
          </DialogTitle>
          <DialogDescription>
            {isCreating
              ? 'Define a new entitlement flag. Changes take effect on next heartbeat.'
              : 'Changes apply immediately to all customers inheriting this flag.'}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto scroll-soft">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Key <span className="text-[var(--destructive)]">*</span></Label>
              <Input
                value={key}
                onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                placeholder="pro-export"
                className="h-10 rounded-2xl font-mono"
                disabled={!isCreating}
              />
            </div>
            <div className="space-y-2">
              <Label>Label <span className="text-[var(--destructive)]">*</span></Label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Pro Export"
                className="h-10 rounded-2xl"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this flag control? Who is eligible by default?"
              className="rounded-2xl min-h-[60px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as FlagType)} disabled={!isCreating}>
                <SelectTrigger className="h-10 rounded-2xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  <SelectItem value="BOOLEAN"><ToggleLeft className="size-4 inline me-2" />Boolean</SelectItem>
                  <SelectItem value="NUMERIC"><Hash className="size-4 inline me-2" />Numeric</SelectItem>
                  <SelectItem value="ENUM"><List className="size-4 inline me-2" />Enum</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Default value</Label>
              {type === 'BOOLEAN' ? (
                <div className="flex items-center gap-2 h-10">
                  <Switch
                    checked={defaultValue === 'true'}
                    onCheckedChange={(v) => setDefaultValue(v ? 'true' : 'false')}
                  />
                  <span className="text-sm font-medium">{defaultValue === 'true' ? 'Enabled' : 'Disabled'}</span>
                </div>
              ) : (
                <Input
                  value={defaultValue}
                  onChange={(e) => setDefaultValue(e.target.value)}
                  placeholder={type === 'NUMERIC' ? '50' : 'standard'}
                  className="h-10 rounded-2xl font-mono"
                />
              )}
            </div>
          </div>

          {/* Metered config — only for NUMERIC flags */}
          {type === 'NUMERIC' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-2xl p-4 bg-[var(--muted)]/50 space-y-3"
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <Switch checked={metered} onCheckedChange={setMetered} className="mt-0.5" />
                <div>
                  <div className="text-sm font-medium flex items-center gap-2">
                    <Gauge className="size-4" /> Metered — count usage against a limit
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-0.5">
                    The SDK will report usage via POST /v1/usage/report. The server enforces the limit and returns 429 when exceeded.
                  </div>
                </div>
              </label>
              {metered && (
                <div className="space-y-2">
                  <Label>Reset period</Label>
                  <Select value={resetPeriod} onValueChange={(v) => setResetPeriod(v as UsagePeriod)}>
                    <SelectTrigger className="h-10 rounded-2xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      <SelectItem value="DAILY">Daily — resets every day</SelectItem>
                      <SelectItem value="MONTHLY">Monthly — resets on the 1st (default)</SelectItem>
                      <SelectItem value="YEARLY">Yearly — resets Jan 1</SelectItem>
                      <SelectItem value="NEVER">Never — cumulative (e.g., storage)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </motion.div>
          )}

          {/* Overrides list (edit mode only) */}
          {!isCreating && flag && (
            <div className="space-y-2">
              <Label>Active overrides ({overridesForFlag(flag.key).length})</Label>
              <div className="max-h-[120px] overflow-y-auto scroll-soft rounded-2xl border border-[var(--border)]">
                {overridesForFlag(flag.key).length === 0 ? (
                  <div className="p-3 text-sm text-[var(--muted-foreground)] text-center">No overrides — all customers use the default.</div>
                ) : (
                  overridesForFlag(flag.key).map((o) => (
                    <div key={o.id} className="flex items-center gap-2 px-3 py-2 border-b border-[var(--border)] last:border-0 text-xs">
                      <Badge variant="outline" className="rounded-full text-[10px]">{o.scope}</Badge>
                      <code className="font-mono flex-1 truncate">{o.scopeId}</code>
                      <code className="font-mono font-medium">= {String(o.value)}</code>
                      <span className="text-[var(--muted-foreground)] truncate max-w-[120px]">{o.reason}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="rounded-full gap-2" onClick={save} disabled={!key || !label}>
            {isCreating ? 'Create flag' : 'Save changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
