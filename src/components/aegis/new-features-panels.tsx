'use client';

import { useState } from 'react';
import { Shield, ShieldAlert, ShieldCheck, Search, Loader2, ExternalLink, AlertTriangle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

/**
 * Dark Web Monitoring Panel
 * Per §8.11: Scan for leaked license keys + credentials on the dark web.
 */
export function DarkWebPanel() {
  const qc = useQueryClient();
  const [scanType, setScanType] = useState<'license_keys' | 'credentials' | 'domains' | 'emails'>('license_keys');

  const findings = useQuery({
    queryKey: ['darkweb-findings'],
    queryFn: async () => {
      const res = await fetch('/api/v1/dark-web/findings');
      const json = await res.json();
      return json.data;
    },
  });

  const scan = useMutation({
    mutationFn: async (input: { scanType: string }) => {
      const res = await fetch('/api/v1/dark-web/scan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message ?? 'Scan failed');
      }
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['darkweb-findings'] });
      toast.success('Scan completed', {
        description: `${data.data.findings.length} findings detected across ${data.data.scan.sourceCount} sources`,
      });
    },
    onError: (e) => toast.error('Scan failed', { description: (e as Error).message }),
  });

  const severityColor: Record<string, string> = {
    critical: 'destructive',
    high: 'warning',
    medium: 'info',
    low: 'muted',
  };

  return (
    <div className="space-y-4">
      {/* Scan trigger */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4" /> Dark Web Monitoring
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground">Scan Type</label>
              <Select value={scanType} onValueChange={(v) => setScanType(v as typeof scanType)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="license_keys">License Keys</SelectItem>
                  <SelectItem value="credentials">Credentials (emails + passwords)</SelectItem>
                  <SelectItem value="domains">Domain mentions</SelectItem>
                  <SelectItem value="emails">Email exposure</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => scan.mutate({ scanType })} disabled={scan.isPending}>
              {scan.isPending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              Scan Now
            </Button>
          </div>

          {/* Summary */}
          {findings.data?.summary && (
            <div className="grid grid-cols-4 gap-3">
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <div className="text-2xl font-bold text-red-500">{findings.data.summary.critical}</div>
                <div className="text-xs text-muted-foreground">Critical</div>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <div className="text-2xl font-bold text-orange-500">{findings.data.summary.high}</div>
                <div className="text-xs text-muted-foreground">High</div>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <div className="text-2xl font-bold text-blue-500">{findings.data.summary.medium}</div>
                <div className="text-xs text-muted-foreground">Medium</div>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <div className="text-2xl font-bold text-green-500">{findings.data.summary.resolved}</div>
                <div className="text-xs text-muted-foreground">Resolved</div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Findings list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Findings ({findings.data?.findings?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {findings.data?.findings?.length > 0 ? (
            <div className="space-y-2">
              {findings.data.findings.map((f: any) => (
                <div key={f.id} className="p-3 rounded-lg bg-muted/50 border-l-4"
                  style={{ borderLeftColor: f.severity === 'critical' ? '#ef4444' : f.severity === 'high' ? '#f97316' : f.severity === 'medium' ? '#3b82f6' : '#6b7280' }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className={`size-4 ${f.severity === 'critical' ? 'text-red-500' : 'text-orange-500'}`} />
                      <Badge variant={severityColor[f.severity] as any} className="capitalize">{f.severity}</Badge>
                      <Badge variant="outline" className="capitalize">{f.source}</Badge>
                      <Badge variant="outline">{f.matchedType}</Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Last seen: {new Date(f.lastSeenAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-2 text-sm">
                    <code className="font-mono text-xs bg-zinc-950 text-zinc-100 px-2 py-1 rounded">{f.matchedValue}</code>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{f.contextSnippet}</div>
                  {f.sourceUrl && (
                    <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs text-blue-500 hover:underline">
                      <ExternalLink className="size-3" /> View source
                    </a>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-8 text-center">
              <ShieldCheck className="size-8 mx-auto mb-2 text-green-500" />
              No findings yet. Run a scan to check for leaked data.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * NFT Minting Panel
 * Per §8.2: License Key NFT Minting — blockchain proof-of-ownership.
 */
export function NftPanel() {
  const qc = useQueryClient();
  const [licenseId, setLicenseId] = useState('');
  const [ownerAddress, setOwnerAddress] = useState('');
  const [chain, setChain] = useState<'polygon' | 'ethereum' | 'base' | 'arbitrum'>('polygon');

  const mints = useQuery({
    queryKey: ['nft-mints'],
    queryFn: async () => {
      const res = await fetch('/api/v1/nft/list');
      const json = await res.json();
      return json.data.mints;
    },
  });

  const mint = useMutation({
    mutationFn: async (input: { licenseId: string; ownerAddress: string; chain: string }) => {
      const res = await fetch('/api/v1/nft/mint', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message ?? 'Mint failed');
      }
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['nft-mints'] });
      toast.success('NFT minted', {
        description: `Token #${data.data.tokenId} on ${data.data.chain} — tx: ${data.data.mintTxHash.slice(0, 18)}...`,
      });
    },
    onError: (e) => toast.error('Mint failed', { description: (e as Error).message }),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4" /> Mint License as NFT
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground">License ID</label>
            <input
              value={licenseId}
              onChange={(e) => setLicenseId(e.target.value)}
              placeholder="lic_001"
              className="w-full mt-1 px-3 py-2 rounded-lg bg-muted text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Owner Wallet Address</label>
            <input
              value={ownerAddress}
              onChange={(e) => setOwnerAddress(e.target.value)}
              placeholder="0x..."
              className="w-full mt-1 px-3 py-2 rounded-lg bg-muted text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Blockchain</label>
            <Select value={chain} onValueChange={(v) => setChain(v as typeof chain)}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="polygon">Polygon (low fees)</SelectItem>
                <SelectItem value="ethereum">Ethereum (mainnet)</SelectItem>
                <SelectItem value="base">Base (L2)</SelectItem>
                <SelectItem value="arbitrum">Arbitrum (L2)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={() => mint.mutate({ licenseId, ownerAddress, chain })}
            disabled={!licenseId || !ownerAddress || mint.isPending}
          >
            {mint.isPending ? <Loader2 className="size-4 animate-spin" /> : <Shield className="size-4" />}
            Mint NFT
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Minted NFTs ({mints.data?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {mints.data?.length > 0 ? (
            <div className="space-y-2">
              {mints.data.map((m: any) => (
                <div key={m.id} className="p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="success">#{m.tokenId}</Badge>
                      <span className="text-sm font-medium">{m.metadata?.name ?? 'Unnamed'}</span>
                    </div>
                    <Badge variant="outline" className="capitalize">{m.chain}</Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Owner: </span>
                      <code className="font-mono">{m.ownerAddress.slice(0, 10)}...{m.ownerAddress.slice(-6)}</code>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Transfers: </span>
                      <span className="font-mono">{m.transferCount}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">License: </span>
                      <code className="font-mono">{m.license?.key ?? m.licenseId}</code>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Customer: </span>
                      <span>{m.license?.customer?.name ?? '—'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-8 text-center">No NFTs minted yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Compliance Center Panel
 */
export function CompliancePanel() {
  const evidence = useQuery({
    queryKey: ['compliance-evidence'],
    queryFn: async () => {
      const res = await fetch('/api/v1/compliance/evidence');
      const json = await res.json();
      return json.data;
    },
  });

  const frameworks = ['GDPR', 'SOC2', 'ISO27001', 'HIPAA', 'PCI_DSS'] as const;
  const frameworkColors: Record<string, string> = {
    GDPR: 'info', SOC2: 'success', ISO27001: 'warning', HIPAA: 'destructive', PCI_DSS: 'muted',
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-5 gap-3">
        {frameworks.map((fw) => (
          <Card key={fw}>
            <CardContent className="pt-4 text-center">
              <div className="text-2xl font-bold">{evidence.data?.summary?.[fw] ?? 0}</div>
              <div className="text-xs text-muted-foreground">{fw}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Evidence Collection ({evidence.data?.evidence?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {evidence.data?.evidence?.length > 0 ? (
            <div className="space-y-2">
              {evidence.data.evidence.map((e: any) => (
                <div key={e.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    <Badge variant={frameworkColors[e.framework] as any}>{e.framework}</Badge>
                    <div>
                      <div className="text-sm font-medium font-mono">{e.control}</div>
                      <div className="text-xs text-muted-foreground capitalize">{e.evidenceType.replace('_', ' ')}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={e.status === 'approved' ? 'success' : e.status === 'expired' ? 'destructive' : 'warning'}>
                      {e.status.replace('_', ' ')}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(e.validFrom).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-8 text-center">No evidence collected yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Partner/Reseller Portal Panel
 */
export function PartnersPanel() {
  const partners = useQuery({
    queryKey: ['partners'],
    queryFn: async () => {
      const res = await fetch('/api/v1/partners');
      const json = await res.json();
      return json.data;
    },
  });

  const tierColors: Record<string, string> = {
    bronze: 'muted', silver: 'info', gold: 'warning', platinum: 'success',
  };

  return (
    <div className="space-y-4">
      {partners.data?.summary && (
        <div className="grid grid-cols-4 gap-3">
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold">{partners.data.summary.total}</div>
            <div className="text-xs text-muted-foreground">Total Partners</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-green-500">${(partners.data.summary.totalSalesCents / 100).toFixed(0)}</div>
            <div className="text-xs text-muted-foreground">Total Sales</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-orange-500">${(partners.data.summary.totalCommissionCents / 100).toFixed(0)}</div>
            <div className="text-xs text-muted-foreground">Commissions Paid</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold">{partners.data.summary.byTier.platinum}</div>
            <div className="text-xs text-muted-foreground">Platinum Tier</div>
          </CardContent></Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Partners ({partners.data?.partners?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {partners.data?.partners?.length > 0 ? (
            <div className="space-y-2">
              {partners.data.partners.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    <Badge variant={tierColors[p.tier] as any} className="capitalize">{p.tier}</Badge>
                    <div>
                      <div className="text-sm font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        Code: <code className="font-mono">{p.referralCode}</code> · {(p.commissionRate * 100).toFixed(0)}% commission
                      </div>
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="text-sm font-mono">${(p.totalSalesCents / 100).toFixed(0)}</div>
                    <div className="text-xs text-muted-foreground">{p.sales?.length ?? 0} recent sales</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-8 text-center">No partners yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Lifecycle Rules Panel
 */
export function LifecycleRulesPanel() {
  const rules = useQuery({
    queryKey: ['lifecycle-rules'],
    queryFn: async () => {
      const res = await fetch('/api/v1/lifecycle-rules');
      const json = await res.json();
      return json.data.rules;
    },
  });

  const triggerIcons: Record<string, string> = {
    'license.expiring': '⏰', 'license.expired': '⏹️', 'payment.failed': '💳',
    'usage.threshold': '📊', 'tamper.detected': '🛡️', 'customer.churn_risk': '📉',
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Lifecycle Automation Rules ({rules.data?.length ?? 0})</CardTitle>
      </CardHeader>
      <CardContent>
        {rules.data?.length > 0 ? (
          <div className="space-y-2">
            {rules.data.map((r: any) => (
              <div key={r.id} className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{triggerIcons[r.trigger] ?? '⚙️'}</span>
                    <div>
                      <div className="text-sm font-medium">{r.name}</div>
                      <div className="text-xs text-muted-foreground">
                        When <code className="font-mono">{r.trigger}</code> → <span className="capitalize">{r.action}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.lastTriggeredAt && (
                      <span className="text-xs text-muted-foreground">
                        Last: {new Date(r.lastTriggeredAt).toLocaleDateString()}
                      </span>
                    )}
                    <Badge variant={r.enabled ? 'success' : 'muted'}>
                      {r.enabled ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                </div>
                {r.triggerCount > 0 && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    Triggered {r.triggerCount} time{r.triggerCount !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-muted-foreground py-8 text-center">No lifecycle rules configured.</div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * SDK Telemetry Dashboard
 */
export function SdkTelemetryPanel() {
  const telemetry = useQuery({
    queryKey: ['sdk-telemetry'],
    queryFn: async () => {
      const res = await fetch('/api/v1/sdk/telemetry?hours=24');
      const json = await res.json();
      return json.data;
    },
    refetchInterval: 30_000, // auto-refresh every 30s
  });

  const languageColors: Record<string, string> = {
    typescript: 'info', python: 'warning', go: 'info', rust: 'destructive', java: 'warning', csharp: 'muted',
  };

  return (
    <div className="space-y-4">
      {telemetry.data?.summary && (
        <div className="grid grid-cols-3 gap-3">
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold">{telemetry.data.summary.totalEvents}</div>
            <div className="text-xs text-muted-foreground">Events (24h)</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-red-500">{telemetry.data.summary.errorRate}%</div>
            <div className="text-xs text-muted-foreground">Error Rate</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold">{telemetry.data.summary.byLanguage?.length ?? 0}</div>
            <div className="text-xs text-muted-foreground">Languages</div>
          </CardContent></Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">By Language</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {telemetry.data?.summary?.byLanguage?.map((l: any) => (
              <div key={l.language} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant={languageColors[l.language] as any} className="capitalize">{l.language}</Badge>
                </div>
                <span className="font-mono text-sm tnum">{l.count}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Events</CardTitle>
        </CardHeader>
        <CardContent>
          {telemetry.data?.events?.length > 0 ? (
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {telemetry.data.events.slice(0, 20).map((e: any) => (
                <div key={e.id} className="flex items-center justify-between text-xs p-2 rounded bg-muted/30">
                  <div className="flex items-center gap-2">
                    <Badge variant={e.success ? 'success' : 'destructive'} className="text-xs">{e.event}</Badge>
                    <span className="font-mono">{e.language} v{e.sdkVersion}</span>
                  </div>
                  <span className="text-muted-foreground">{new Date(e.timestamp).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-8 text-center">No telemetry events.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Webhook Delivery Timeline Panel
 */
export function WebhookTimelinePanel() {
  const deliveries = useQuery({
    queryKey: ['webhook-deliveries'],
    queryFn: async () => {
      const res = await fetch('/api/v1/webhooks/deliveries?limit=50');
      const json = await res.json();
      return json.data;
    },
  });

  const statusColors: Record<string, string> = {
    delivered: 'success', failed: 'destructive', retrying: 'warning', dead_letter: 'destructive', pending: 'muted',
  };

  return (
    <div className="space-y-4">
      {deliveries.data?.summary && (
        <div className="grid grid-cols-5 gap-3">
          <Card><CardContent className="pt-4 text-center">
            <div className="text-xl font-bold">{deliveries.data.summary.total}</div>
            <div className="text-xs text-muted-foreground">Total</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-xl font-bold text-green-500">{deliveries.data.summary.delivered}</div>
            <div className="text-xs text-muted-foreground">Delivered</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-xl font-bold text-red-500">{deliveries.data.summary.failed}</div>
            <div className="text-xs text-muted-foreground">Failed</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-xl font-bold text-orange-500">{deliveries.data.summary.retrying}</div>
            <div className="text-xs text-muted-foreground">Retrying</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-xl font-bold">{deliveries.data.summary.avgResponseMs?.toFixed(0) ?? 0}ms</div>
            <div className="text-xs text-muted-foreground">Avg Response</div>
          </CardContent></Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Delivery Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          {deliveries.data?.deliveries?.length > 0 ? (
            <div className="space-y-1 max-h-96 overflow-y-auto">
              {deliveries.data.deliveries.map((d: any) => (
                <div key={d.id} className="flex items-center justify-between p-2 rounded bg-muted/30 text-xs">
                  <div className="flex items-center gap-2">
                    <div className={`size-2 rounded-full ${
                      d.status === 'delivered' ? 'bg-green-500' :
                      d.status === 'failed' ? 'bg-red-500' :
                      d.status === 'retrying' ? 'bg-orange-500' : 'bg-gray-500'
                    }`} />
                    <code className="font-mono">{d.event}</code>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-mono truncate max-w-48">{d.endpoint?.url}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {d.responseStatus && <Badge variant="outline" className="text-xs">{d.responseStatus}</Badge>}
                    {d.responseTimeMs && <span className="text-muted-foreground tnum">{d.responseTimeMs}ms</span>}
                    <Badge variant={statusColors[d.status] as any} className="text-xs">{d.status}</Badge>
                    <span className="text-muted-foreground">{new Date(d.createdAt).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-8 text-center">No webhook deliveries yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
