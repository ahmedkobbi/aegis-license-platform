'use client';

import { useState } from 'react';
import { Ticket, Plus, Search, Percent, DollarSign, Clock, Gift, Sparkles } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

const DISCOUNT_TYPES = [
  { id: 'percent', label: 'Percentage off', icon: Percent },
  { id: 'fixed', label: 'Fixed amount off', icon: DollarSign },
  { id: 'trial_extension', label: 'Trial extension (days)', icon: Clock },
  { id: 'feature_unlock', label: 'Feature unlock', icon: Gift },
] as const;

/**
 * #8 Coupon + Promo Code System Panel
 * Per §8.4: Coupons with stacking, redemption limits, time windows, policy scoping.
 */
export function CouponsPanel() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<typeof DISCOUNT_TYPES[number]['id']>('percent');
  const [discountValue, setDiscountValue] = useState(20);
  const [maxRedemptions, setMaxRedemptions] = useState(100);
  const [newCustomersOnly, setNewCustomersOnly] = useState(false);

  // Validate form
  const [validateCode, setValidateCode] = useState('');
  const [validateCustomerId, setValidateCustomerId] = useState('cus_001');
  const [validatePolicyId, setValidatePolicyId] = useState('pol_atlas_pro');
  const [validateAmount, setValidateAmount] = useState(4900);
  const [validateResult, setValidateResult] = useState<any>(null);

  const coupons = useQuery({
    queryKey: ['coupons'],
    queryFn: async () => {
      const res = await fetch('/api/v1/coupons');
      const json = await res.json();
      return json.data.coupons;
    },
  });

  const create = useMutation({
    mutationFn: async (input: any) => {
      const res = await fetch('/api/v1/coupons', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message ?? 'Failed');
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coupons'] });
      toast.success('Coupon created');
      setShowForm(false);
      setCode(''); setDescription(''); setDiscountValue(20);
    },
    onError: (e) => toast.error('Failed to create coupon', { description: (e as Error).message }),
  });

  const validate = useMutation({
    mutationFn: async (input: any) => {
      const res = await fetch('/api/v1/coupons/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      return res.json();
    },
    onSuccess: (data) => {
      setValidateResult(data.data);
      if (data.data.valid) toast.success('Coupon is valid');
      else toast.error('Coupon invalid', { description: data.data.errors?.join(', ') });
    },
  });

  return (
    <div className="space-y-4">
      {/* Coupons list */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            <span className="flex items-center gap-2"><Ticket className="size-4" /> Coupons ({coupons.data?.length ?? 0})</span>
            <Button size="sm" onClick={() => setShowForm(!showForm)}>
              <Plus className="size-4" /> New Coupon
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {coupons.data?.length > 0 ? (
            <div className="space-y-2">
              {coupons.data.map((c: any) => {
                const Icon = DISCOUNT_TYPES.find((t) => t.id === c.discountType)?.icon ?? Percent;
                return (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <div className="flex items-center gap-3">
                      <Icon className="size-4 text-muted-foreground" />
                      <div>
                        <div className="flex items-center gap-2">
                          <code className="text-sm font-mono font-bold">{c.code}</code>
                          <Badge variant={c.active ? 'success' : 'muted'} className="text-xs">
                            {c.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {c.description ?? c.discountType} · {c.redemptionsCount}/{c.maxRedemptions ?? '∞'} redeemed
                          {c.endsAt && ` · expires ${new Date(c.endsAt).toLocaleDateString()}`}
                        </div>
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="text-sm font-mono">
                        {c.discountType === 'percent' && `${c.discountValue}% off`}
                        {c.discountType === 'fixed' && `$${(c.discountValue / 100).toFixed(0)} off`}
                        {c.discountType === 'trial_extension' && `+${c.discountValue} days`}
                        {c.discountType === 'feature_unlock' && `Feature unlock`}
                      </div>
                      {c.newCustomersOnly && (
                        <Badge variant="outline" className="text-xs mt-1">New customers</Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-4 text-center">No coupons yet.</div>
          )}
        </CardContent>
      </Card>

      {/* Create coupon form */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create Coupon</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs">Code (uppercase)</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WELCOME20" className="mt-1 font-mono" />
              </div>
              <div>
                <Label className="text-xs">Description</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="20% off for new customers" className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Discount Type</Label>
                <Select value={discountType} onValueChange={(v) => setDiscountType(v as typeof discountType)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DISCOUNT_TYPES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Value ({discountType === 'percent' ? '%' : discountType === 'fixed' ? 'cents' : 'days'})</Label>
                <Input type="number" value={discountValue} onChange={(e) => setDiscountValue(parseInt(e.target.value) || 0)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max Redemptions</Label>
                <Input type="number" value={maxRedemptions} onChange={(e) => setMaxRedemptions(parseInt(e.target.value) || 0)} className="mt-1" />
              </div>
              <div className="flex items-end gap-2 pb-2">
                <input type="checkbox" id="newOnly" checked={newCustomersOnly} onChange={(e) => setNewCustomersOnly(e.target.checked)} />
                <Label htmlFor="newOnly" className="text-xs cursor-pointer">New customers only</Label>
              </div>
            </div>
            <Button
              onClick={() => create.mutate({ code, description, discountType, discountValue, maxRedemptions, newCustomersOnly, active: true })}
              disabled={!code || create.isPending}
            >
              <Sparkles className="size-4" /> Create Coupon
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Coupon validator */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="size-4" />
            Validate Coupon
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Input value={validateCode} onChange={(e) => setValidateCode(e.target.value.toUpperCase())} placeholder="CODE" className="font-mono" />
            <Input value={validateCustomerId} onChange={(e) => setValidateCustomerId(e.target.value)} placeholder="cus_001" />
            <Input value={validatePolicyId} onChange={(e) => setValidatePolicyId(e.target.value)} placeholder="pol_atlas_pro" />
            <Input type="number" value={validateAmount} onChange={(e) => setValidateAmount(parseInt(e.target.value) || 0)} placeholder="4900" />
          </div>
          <Button
            onClick={() => validate.mutate({
              code: validateCode,
              customerId: validateCustomerId,
              policyId: validatePolicyId,
              originalAmountCents: validateAmount,
            })}
            disabled={!validateCode || validate.isPending}
            size="sm"
          >
            <Search className="size-4" /> Validate
          </Button>

          {validateResult && (
            <div className={`p-3 rounded-lg ${validateResult.valid ? 'bg-green-500/10 border border-green-500/30' : 'bg-red-500/10 border border-red-500/30'}`}>
              <div className="flex items-center gap-2 text-sm font-medium">
                {validateResult.valid ? '✓ Valid' : '✗ Invalid'}
                {validateResult.errors?.length > 0 && (
                  <span className="text-red-500 text-xs">— {validateResult.errors.join(', ')}</span>
                )}
              </div>
              {validateResult.valid && (
                <div className="mt-2 text-xs space-y-1">
                  <div>Original: ${(validateResult.originalAmountCents / 100).toFixed(2)}</div>
                  <div>Discounted: ${(validateResult.discountedAmountCents / 100).toFixed(2)}</div>
                  <div className="text-green-500 font-medium">Savings: ${(validateResult.savingsCents / 100).toFixed(2)}</div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
