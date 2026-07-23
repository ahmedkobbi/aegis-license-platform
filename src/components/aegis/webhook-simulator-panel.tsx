'use client';

import { useState } from 'react';
import { Send, Clock, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

const EVENT_TYPES = [
  'license.created', 'license.updated', 'license.revoked',
  'machine.activated', 'machine.deactivated',
  'wallet.credited', 'wallet.refunded',
  'tamper.signal',
] as const;

/**
 * #6 Webhook Event Simulator Panel
 * Per §8.11: "Webhook Event Simulator — test endpoint delivery without
 * triggering real events. Records response status, time, and errors."
 */
export function WebhookSimulatorPanel() {
  const qc = useQueryClient();
  const [endpointId, setEndpointId] = useState('');
  const [event, setEvent] = useState<typeof EVENT_TYPES[number]>('license.created');
  const [customPayload, setCustomPayload] = useState('');

  const endpoints = useQuery({
    queryKey: ['webhooks'],
    queryFn: async () => {
      const res = await fetch('/api/v1/webhooks');
      const json = await res.json();
      return json.data.webhooks;
    },
  });

  const simulations = useQuery({
    queryKey: ['webhook-simulations'],
    queryFn: async () => {
      const res = await fetch('/api/v1/webhooks/simulate?history=1');
      // Fallback: query DB via audit log
      return [];
    },
    enabled: false,
  });

  const simulate = useMutation({
    mutationFn: async (input: { endpointId: string; event: string; payload?: Record<string, unknown> }) => {
      const res = await fetch('/api/v1/webhooks/simulate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Simulation failed');
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['webhook-simulations'] });
      if (data.data.simulation.success) {
        toast.success('Delivery successful', {
          description: `${data.data.simulation.responseStatus} · ${data.data.simulation.responseTimeMs}ms`,
        });
      } else {
        toast.error('Delivery failed', {
          description: data.data.simulation.errorMessage ?? `HTTP ${data.data.simulation.responseStatus}`,
        });
      }
    },
  });

  const activeEndpoints = endpoints.data?.filter((e: any) => e.active) ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="size-4" />
            Simulate Webhook Delivery
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Endpoint</Label>
              <Select value={endpointId} onValueChange={setEndpointId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select endpoint" /></SelectTrigger>
                <SelectContent>
                  {activeEndpoints.map((e: any) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.url.slice(0, 50)}{e.url.length > 50 ? '…' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Event Type</Label>
              <Select value={event} onValueChange={(v) => setEvent(v as typeof event)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EVENT_TYPES.map((e) => (
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs">Custom Payload (JSON, optional — defaults to template)</Label>
            <Textarea
              value={customPayload}
              onChange={(e) => setCustomPayload(e.target.value)}
              placeholder='{"licenseId":"lic_demo","key":"AEGIS-XXXX-XXXX-XXXX-XXXX"}'
              className="mt-1 font-mono text-xs"
              rows={4}
            />
          </div>

          <Button
            onClick={() => {
              let payload: Record<string, unknown> | undefined;
              if (customPayload.trim()) {
                try {
                  payload = JSON.parse(customPayload);
                } catch {
                  toast.error('Invalid JSON payload');
                  return;
                }
              }
              simulate.mutate({ endpointId, event, payload });
            }}
            disabled={!endpointId || simulate.isPending}
          >
            <Send className="size-4" />
            Send Simulated Webhook
          </Button>
        </CardContent>
      </Card>

      {endpoints.data && endpoints.data.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Endpoints ({endpoints.data.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {endpoints.data.map((e: any) => (
                <div key={e.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-sm font-mono truncate">{e.url}</div>
                    <div className="text-xs text-muted-foreground">
                      {e.events.length} events · created {new Date(e.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge variant={e.active ? 'success' : 'muted'}>
                    {e.active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
