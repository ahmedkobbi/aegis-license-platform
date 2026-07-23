'use client';

import { useState } from 'react';
import { Shield, Smartphone, Globe, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

/**
 * #10 ZTNA for Admin Panel
 * Per §10: Zero Trust Network Access — device posture + IP allowlist + context MFA.
 *
 * Each session is evaluated against 3 checks:
 *   1. IP allowlist — is the source IP trusted?
 *   2. Device posture — is the device trusted + posture score ≥ 80?
 *   3. Context MFA — is the user MFA-verified in the last hour?
 *
 * If any check fails, the session gets reduced scopes + contextMfaRequired.
 */
export function ZtnaPanel() {
  const qc = useQueryClient();
  const [cidr, setCidr] = useState('');
  const [label, setLabel] = useState('');
  const [trusted, setTrusted] = useState(true);

  const devices = useQuery({
    queryKey: ['device-posture'],
    queryFn: async () => {
      const res = await fetch('/api/v1/ztna/device-posture');
      const json = await res.json();
      return json.data.devices;
    },
  });

  const allowlist = useQuery({
    queryKey: ['ip-allowlist'],
    queryFn: async () => {
      const res = await fetch('/api/v1/ip-allowlist');
      const json = await res.json();
      return json.data.entries;
    },
  });

  const sessions = useQuery({
    queryKey: ['ztna-sessions'],
    queryFn: async () => {
      const res = await fetch('/api/v1/ztna/sessions');
      const json = await res.json();
      return json.data.sessions;
    },
  });

  const addEntry = useMutation({
    mutationFn: async (input: { cidr: string; label?: string; trusted: boolean }) => {
      const res = await fetch('/api/v1/ip-allowlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Failed');
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ip-allowlist'] });
      toast.success('IP allowlist entry added');
      setCidr(''); setLabel('');
    },
    onError: (e) => toast.error('Failed', { description: (e as Error).message }),
  });

  const startSession = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/v1/ztna/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['ztna-sessions'] });
      const ev = data.data.evaluation;
      toast.info(`Session established — ${ev.contextMfaRequired ? 'context MFA required' : 'full access'}`, {
        description: `IP: ${ev.ipTrusted ? '✓' : '✗'} · Device: ${ev.deviceTrusted ? '✓' : '✗'} · Posture: ${ev.postureScore}/100`,
        duration: 8000,
      });
    },
  });

  return (
    <div className="space-y-4">
      {/* Session evaluator */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4" /> Session Evaluation
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">
            Start a new ZTNA session — the server evaluates IP + device posture + context MFA.
          </p>
          <Button onClick={() => startSession.mutate()} disabled={startSession.isPending}>
            <Lock className="size-4" /> Establish Session
          </Button>

          {startSession.data?.data?.evaluation && (
            <div className="mt-3 p-3 rounded-lg bg-muted/50 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span>IP Trusted</span>
                {startSession.data.data.evaluation.ipTrusted ? <CheckCircle2 className="size-4 text-green-500" /> : <AlertCircle className="size-4 text-red-500" />}
              </div>
              <div className="flex items-center justify-between">
                <span>Device Trusted</span>
                {startSession.data.data.evaluation.deviceTrusted ? <CheckCircle2 className="size-4 text-green-500" /> : <AlertCircle className="size-4 text-red-500" />}
              </div>
              <div className="flex items-center justify-between">
                <span>Posture Score</span>
                <Badge variant={startSession.data.data.evaluation.postureScore >= 80 ? 'success' : 'warning'}>
                  {startSession.data.data.evaluation.postureScore}/100
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Context MFA Required</span>
                <Badge variant={startSession.data.data.evaluation.contextMfaRequired ? 'warning' : 'success'}>
                  {startSession.data.data.evaluation.contextMfaRequired ? 'Yes' : 'No'}
                </Badge>
              </div>
              <div className="pt-2 border-t">
                <div className="text-xs text-muted-foreground">Granted Scopes</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {startSession.data.data.evaluation.grantedScopes.map((s: string) => (
                    <Badge key={s} variant="outline" className="text-xs">{s}</Badge>
                  ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Device posture */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Smartphone className="size-4" /> Device Posture ({devices.data?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {devices.data?.map((d: any) => (
            <div key={d.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50 mb-2">
              <div>
                <div className="text-sm font-medium">{d.deviceLabel ?? d.deviceId}</div>
                <div className="text-xs text-muted-foreground">
                  {d.platform ?? 'unknown'} · {d.browser ?? 'unknown'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={d.postureScore >= 80 ? 'success' : d.postureScore >= 50 ? 'warning' : 'destructive'}>
                  {d.postureScore}/100
                </Badge>
                <Badge variant={d.trusted ? 'success' : 'muted'}>
                  {d.trusted ? 'Trusted' : 'Untrusted'}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* IP allowlist */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="size-4" /> IP Allowlist ({allowlist.data?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {allowlist.data?.map((e: any) => (
            <div key={e.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
              <div>
                <code className="text-sm font-mono">{e.cidr}</code>
                {e.label && <div className="text-xs text-muted-foreground">{e.label}</div>}
              </div>
              <Badge variant={e.trusted ? 'success' : 'muted'}>{e.trusted ? 'Trusted' : 'Logged'}</Badge>
            </div>
          ))}

          <div className="pt-2 border-t space-y-2">
            <Input value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="203.0.113.0/24" className="font-mono text-xs" />
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (e.g. HQ office)" />
            <div className="flex items-center gap-2">
              <input type="checkbox" id="trusted" checked={trusted} onChange={(e) => setTrusted(e.target.checked)} />
              <Label htmlFor="trusted" className="text-xs cursor-pointer">Trusted (skip MFA)</Label>
            </div>
            <Button size="sm" onClick={() => addEntry.mutate({ cidr, label, trusted })} disabled={!cidr}>
              Add Entry
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Active sessions */}
      {sessions.data?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Sessions ({sessions.data.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {sessions.data?.slice(0, 5).map((s: any) => (
              <div key={s.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50 mb-1 text-sm">
                <div>
                  <div className="font-mono text-xs">{s.ip}</div>
                  <div className="text-xs text-muted-foreground">expires {new Date(s.expiresAt).toLocaleString()}</div>
                </div>
                <Badge variant={s.contextMfaRequired ? 'warning' : 'success'}>
                  {s.contextMfaRequired ? 'MFA Required' : 'Full Access'}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
