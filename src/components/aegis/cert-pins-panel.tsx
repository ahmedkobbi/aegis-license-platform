'use client';

import { useState } from 'react';
import { Shield, Lock, RefreshCw, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

/**
 * #9 Certificate Pinning + SDK Tamper Sealing Panel
 * Per §8.3: Pin rotation (staged → active → retired) + tamper rule configuration.
 */
export function CertPinsPanel() {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [spkiBase64, setSpkiBase64] = useState('');
  const [notes, setNotes] = useState('');

  const pins = useQuery({
    queryKey: ['cert-pins'],
    queryFn: async () => {
      const res = await fetch('/api/v1/cert-pins');
      const json = await res.json();
      return json.data.pins;
    },
  });

  const rules = useQuery({
    queryKey: ['tamper-rules'],
    queryFn: async () => {
      const res = await fetch('/api/v1/tamper-rules');
      const json = await res.json();
      return json.data.rules;
    },
  });

  const addPin = useMutation({
    mutationFn: async (input: { label: string; spkiBase64: string; notes?: string }) => {
      const res = await fetch('/api/v1/cert-pins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Failed to stage pin');
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cert-pins'] });
      toast.success('Pin staged — promote to active via rotation');
      setLabel(''); setSpkiBase64(''); setNotes('');
    },
    onError: (e) => toast.error('Failed', { description: (e as Error).message }),
  });

  const rotate = useMutation({
    mutationFn: async (newPinId: string) => {
      const res = await fetch('/api/v1/cert-pins/rotate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ newPinId }),
      });
      if (!res.ok) throw new Error('Rotation failed');
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cert-pins'] });
      toast.success('Certificate pin rotated');
    },
  });

  const updateRule = useMutation({
    mutationFn: async (input: any) => {
      const res = await fetch('/api/v1/tamper-rules', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Failed');
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tamper-rules'] });
      toast.success('Tamper rule updated');
    },
  });

  return (
    <div className="space-y-4">
      {/* Certificate pins */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4" /> Certificate Pins ({pins.data?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {pins.data?.map((p: any) => (
            <div key={p.id} className="p-3 rounded-lg bg-muted/50">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{p.label}</span>
                    <Badge variant={p.status === 'active' ? 'success' : p.status === 'staged' ? 'warning' : 'muted'}>
                      {p.status}
                    </Badge>
                  </div>
                  <code className="text-xs font-mono text-muted-foreground block mt-1 break-all">{p.publicKeyHash.slice(0, 40)}…</code>
                  {p.notes && <div className="text-xs text-muted-foreground mt-1">{p.notes}</div>}
                </div>
                {p.status === 'staged' && (
                  <Button size="sm" variant="outline" onClick={() => rotate.mutate(p.id)} disabled={rotate.isPending}>
                    <RefreshCw className="size-4" /> Promote
                  </Button>
                )}
              </div>
            </div>
          ))}

          {/* Add new pin */}
          <div className="pt-2 border-t space-y-2">
            <div className="text-xs font-medium">Stage New Pin</div>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (e.g. Production v3)" />
            <Input value={spkiBase64} onChange={(e) => setSpkiBase64(e.target.value)} placeholder="Base64 SPKI" className="font-mono text-xs" />
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" />
            <Button size="sm" onClick={() => addPin.mutate({ label, spkiBase64, notes })} disabled={!label || !spkiBase64}>
              <Lock className="size-4" /> Stage Pin
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tamper rules */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="size-4" /> Tamper Rules ({rules.data?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {rules.data?.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div>
                  <div className="text-sm font-mono">{r.signalType}</div>
                  <div className="text-xs text-muted-foreground">
                    Risk: {r.riskScore}/100 · Cooldown: {r.cooldownMinutes}min
                    {r.dualControlRequired && ' · Dual-control'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={r.autoAction === 'wipe' ? 'destructive' : r.autoAction === 'lock' ? 'warning' : r.autoAction === 'warn' ? 'info' : 'muted'}>
                    {r.autoAction}
                  </Badge>
                  <Badge variant={r.enabled ? 'success' : 'muted'}>{r.enabled ? 'On' : 'Off'}</Badge>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
