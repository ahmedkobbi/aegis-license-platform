'use client';

import { useState } from 'react';
import { Calculator, TrendingUp, Layers, Box, AlertCircle } from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { toast } from 'sonner';

const MODEL_TYPES = [
  { id: 'flat', label: 'Flat — single price', icon: Box },
  { id: 'tiered', label: 'Tiered — price by quantity band', icon: Layers },
  { id: 'overage', label: 'Overage — base + per-unit above included', icon: TrendingUp },
  { id: 'stair_step', label: 'Stair-step — package pricing', icon: Calculator },
] as const;

/**
 * #7 Usage-Based Pricing Panel
 * Per §8.4: "Cost preview before checkout — never surprise the customer."
 *
 * Shows all pricing models + a live cost calculator for any policy + quantity.
 */
export function PricingPanel() {
  const [policyId, setPolicyId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const models = useQuery({
    queryKey: ['pricing-models'],
    queryFn: async () => {
      const res = await fetch('/api/v1/pricing/models');
      const json = await res.json();
      return json.data.models;
    },
  });

  const policies = useQuery({
    queryKey: ['policies'],
    queryFn: async () => {
      const res = await fetch('/api/v1/policies');
      const json = await res.json();
      return json.data.policies;
    },
  });

  const preview = useMutation({
    mutationFn: async (input: { policyId: string; quantity: number }) => {
      const res = await fetch('/api/v1/pricing/preview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Preview failed');
      return res.json();
    },
    onError: () => toast.error('Could not compute pricing preview'),
  });

  return (
    <div className="space-y-4">
      {/* Pricing models list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configured Pricing Models ({models.data?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {models.isLoading ? (
            <div className="text-sm text-muted-foreground py-4 text-center">Loading…</div>
          ) : models.data?.length > 0 ? (
            <div className="space-y-2">
              {models.data.map((m: any) => {
                const Icon = MODEL_TYPES.find((t) => t.id === m.modelType)?.icon ?? Box;
                const tiers = m.tiers?.length ? m.tiers : [];
                return (
                  <div key={m.id} className="p-3 rounded-lg bg-muted/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon className="size-4 text-muted-foreground" />
                        <div>
                          <div className="text-sm font-medium">{m.policyName ?? m.policyId}</div>
                          <div className="text-xs text-muted-foreground capitalize">{m.modelType} · {m.productName}</div>
                        </div>
                      </div>
                      <div className="text-end">
                        <div className="text-sm font-mono">{formatCurrency(m.basePriceCents, 'en')}</div>
                        {m.overagePriceCents != null && (
                          <div className="text-xs text-muted-foreground">
                            +{formatCurrency(m.overagePriceCents, 'en')}/unit over {m.includedQuantity}
                          </div>
                        )}
                      </div>
                    </div>
                    {tiers.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {tiers.map((t: any, i: number) => (
                          <Badge key={i} variant="outline" className="text-xs">
                            {t.label}: {formatCurrency(t.priceCents, 'en')}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-4 text-center">No pricing models configured.</div>
          )}
        </CardContent>
      </Card>

      {/* Cost preview calculator */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calculator className="size-4" />
            Cost Preview Calculator
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Policy</Label>
              <Select value={policyId} onValueChange={setPolicyId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select policy" /></SelectTrigger>
                <SelectContent>
                  {policies.data?.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Quantity</Label>
              <Input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="mt-1"
              />
            </div>
          </div>

          <Button
            onClick={() => preview.mutate({ policyId, quantity })}
            disabled={!policyId || preview.isPending}
          >
            <Calculator className="size-4" />
            Compute Cost
          </Button>

          {preview.data?.data && (
            <div className="mt-4 p-4 rounded-lg bg-muted/50 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Model Type</span>
                <Badge variant="outline" className="capitalize">{preview.data.data.modelType}</Badge>
              </div>
              {preview.data.data.breakdown?.map((b: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{b.label}</span>
                  <span className="font-mono">{formatCurrency(b.amountCents, 'en')}</span>
                </div>
              ))}
              <div className="border-t pt-2 flex items-center justify-between">
                <span className="font-medium">Total</span>
                <span className="font-mono text-lg font-bold">{formatCurrency(preview.data.data.totalCents, 'en')}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
