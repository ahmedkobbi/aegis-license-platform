'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, KeyRound, DollarSign, Ticket, Brain, Lock, Zap, Plus, Copy, Check,
  Building2, Users, Globe, AlertTriangle, CheckCircle2, Loader2, Send,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  ssoConfigs, roleViewConfigs, pricingModels, computeUsageCost,
  coupons, sdkIntegrityConfig, ztnaConfig, generateAutoResponse,
  type Coupon,
} from '@/lib/enterprise-features';
import { supportTickets } from '@/lib/mock-data';

type Tab = 'sso' | 'rbac' | 'pricing' | 'coupons' | 'tamper' | 'ztna' | 'ai-support';

export function EnterpriseSettingsView() {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>('sso');

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
      <TabsList className="bg-[var(--surface)] p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
        <TabsTrigger value="sso" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Shield className="size-4" /> SSO/SCIM</TabsTrigger>
        <TabsTrigger value="rbac" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Users className="size-4" /> Role Views</TabsTrigger>
        <TabsTrigger value="pricing" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><DollarSign className="size-4" /> Usage Pricing</TabsTrigger>
        <TabsTrigger value="coupons" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Ticket className="size-4" /> Coupons</TabsTrigger>
        <TabsTrigger value="tamper" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Lock className="size-4" /> Tamper Sealing</TabsTrigger>
        <TabsTrigger value="ztna" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Shield className="size-4" /> ZTNA</TabsTrigger>
        <TabsTrigger value="ai-support" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Brain className="size-4" /> AI Support</TabsTrigger>
      </TabsList>

      <TabsContent value="sso" className="mt-4"><SSOTab /></TabsContent>
      <TabsContent value="rbac" className="mt-4"><RBACTab /></TabsContent>
      <TabsContent value="pricing" className="mt-4"><PricingTab /></TabsContent>
      <TabsContent value="coupons" className="mt-4"><CouponsTab /></TabsContent>
      <TabsContent value="tamper" className="mt-4"><TamperTab /></TabsContent>
      <TabsContent value="ztna" className="mt-4"><ZTNATab /></TabsContent>
      <TabsContent value="ai-support" className="mt-4"><AISupportTab /></TabsContent>
    </Tabs>
  );
}

// ── SSO/SCIM Tab ───────────────────────────────────────────────────────

function SSOTab() {
  const sso = ssoConfigs[0]!;
  return (
    <div className="space-y-4">
      <div className="surface-card p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center"><Building2 className="size-5" /></div>
            <div>
              <h3 className="font-semibold">SAML 2.0 SSO Configuration</h3>
              <p className="text-xs text-[var(--muted-foreground)]">Enterprise single sign-on via Okta, Azure AD, Google, OneLogin</p>
            </div>
          </div>
          <Switch checked={sso.enabled} />
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><Label className="text-xs">IdP Type</Label><div className="font-medium capitalize">{sso.idpType}</div></div>
          <div><Label className="text-xs">IdP Entity ID</Label><div className="font-mono text-xs truncate">{sso.idpEntityId}</div></div>
          <div><Label className="text-xs">ACS URL</Label><div className="font-mono text-xs truncate">{sso.acsUrl}</div></div>
          <div><Label className="text-xs">Cert Fingerprint</Label><div className="font-mono text-xs">{sso.certificateFingerprint.slice(0, 23)}…</div></div>
          <div><Label className="text-xs">SCIM Enabled</Label><div className="flex items-center gap-2"><Switch checked={sso.scimEnabled} /> <span className="text-xs">{sso.scimEndpoint}</span></div></div>
          <div><Label className="text-xs">JIT Provisioning</Label><div className="flex items-center gap-2"><Switch checked={sso.jitProvisioning} /> <span className="text-xs">Auto-create on first login</span></div></div>
        </div>
      </div>
      <div className="surface-card p-5">
        <h4 className="font-semibold mb-3">SCIM Group → Role Mappings</h4>
        <div className="space-y-2">
          {sso.groupMappings.map((m) => (
            <div key={m.idpGroup} className="flex items-center gap-3 rounded-2xl p-3 bg-[var(--muted)]/50">
              <Badge variant="outline" className="rounded-full">{m.idpGroup}</Badge>
              <span className="text-[var(--muted-foreground)]">→</span>
              <Badge variant="outline" className="rounded-full text-[var(--primary)]">{m.aegisRole}</Badge>
            </div>
          ))}
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between text-sm">
          <span className="text-[var(--muted-foreground)]">Last SCIM sync: {new Date(sso.lastSyncAt!).toLocaleString()}</span>
          <span className="font-medium tnum">{sso.provisionedUsers} provisioned users</span>
        </div>
      </div>
    </div>
  );
}

// ── RBAC Tab ───────────────────────────────────────────────────────────

function RBACTab() {
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--muted-foreground)] mb-2">Each role sees only their permitted navigation items. Dashboards are scoped per role.</p>
      {roleViewConfigs.map((r) => (
        <div key={r.role} className="surface-card p-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="font-semibold capitalize">{r.label}</div>
              <div className="text-xs text-[var(--muted-foreground)]">{r.description}</div>
            </div>
            <Badge variant="outline" className="rounded-full">{r.visibleNav.length} views</Badge>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {r.visibleNav.map((nav) => (
              <Badge key={nav} variant="outline" className="rounded-full text-[10px]">{nav}</Badge>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Usage Pricing Tab ──────────────────────────────────────────────────

function PricingTab() {
  return (
    <div className="space-y-4">
      {pricingModels.filter((m) => m.model !== 'flat').map((model) => {
        const cost = computeUsageCost('cus_001', model.policyId);
        return (
          <div key={model.policyId} className="surface-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-semibold capitalize">{model.model} pricing</h3>
                <p className="text-xs text-[var(--muted-foreground)]">{model.policyId}</p>
              </div>
              <Badge variant="outline" className="rounded-full">Base: ${(model.basePriceCents / 100).toFixed(0)}/mo</Badge>
            </div>
            <div className="space-y-3">
              {cost.lineItems.map((li) => (
                <div key={li.feature} className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-sm font-medium">{li.feature}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{li.used} / {li.included} included · ${li.unitPriceCents / 100} {li.feature === 'api-calls' ? 'per 1K calls' : 'per unit'}</div>
                  </div>
                  <div className="text-end">
                    <div className="num-display text-sm">${(li.costCents / 100).toFixed(2)}</div>
                    {li.overage > 0 && <div className="text-xs text-[var(--warning)]">+{li.overage} overage</div>}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between">
              <div>
                <div className="text-xs text-[var(--muted-foreground)]">Projected monthly cost</div>
                <div className="num-display text-xl text-[var(--primary)]">${(cost.projectedMonthlyCostCents / 100).toFixed(2)}</div>
              </div>
              <div className="text-end">
                <div className="text-xs text-[var(--muted-foreground)]">Current period</div>
                <div className="num-display text-lg">${(cost.totalCostCents / 100).toFixed(2)}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Coupons Tab ────────────────────────────────────────────────────────

function CouponsTab() {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button className="rounded-full gap-2" onClick={() => toast.success('Coupon created (demo)')}><Plus className="size-4" /> New coupon</Button>
      </div>
      {coupons.map((c) => (
        <div key={c.id} className="surface-card p-4 flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <code className="font-mono font-bold text-sm">{c.code}</code>
              {!c.active && <Badge variant="outline" className="rounded-full text-[10px] text-[var(--muted-foreground)]">Inactive</Badge>}
            </div>
            <div className="text-xs text-[var(--muted-foreground)] mt-1">
              {c.type === 'percentage' ? `${c.value}% off` : c.type === 'fixed' ? `$${(c.value / 100).toFixed(0)} off` : `${c.value} month(s) free`}
              {' · '}
              {c.duration === 'once' ? 'one-time' : c.duration === 'repeating' ? `for ${c.durationMonths} months` : 'forever'}
              {c.affiliate && ` · Affiliate: ${c.affiliate} (${c.commissionPct}% commission)`}
            </div>
          </div>
          <div className="text-end shrink-0">
            <div className="num-display text-sm">{c.redemptionsCount}</div>
            <div className="text-[10px] text-[var(--muted-foreground)] uppercase">redeemed</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Tamper Sealing Tab ─────────────────────────────────────────────────

function TamperTab() {
  const cfg = sdkIntegrityConfig;
  return (
    <div className="space-y-4">
      <div className="surface-card p-5">
        <h3 className="font-semibold mb-4 flex items-center gap-2"><Lock className="size-4" /> SDK Integrity Configuration</h3>
        <div className="space-y-3">
          {[
            { label: 'Anti-Debug', desc: 'Detect x64dbg, Cheat Engine, IDA, lldb, gdb', enabled: cfg.antiDebugEnabled },
            { label: 'Anti-VM', desc: 'Detect VMware, VirtualBox, QEMU (with allow-list)', enabled: cfg.antiVmEnabled },
            { label: 'Code Obfuscation', desc: 'Control-flow flattening on critical paths', enabled: cfg.obfuscationEnabled },
            { label: 'Fail-Closed', desc: 'Refuse to unlock if any integrity check fails', enabled: cfg.failClosed },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between rounded-2xl p-3 bg-[var(--muted)]/50">
              <div>
                <div className="text-sm font-medium">{item.label}</div>
                <div className="text-xs text-[var(--muted-foreground)]">{item.desc}</div>
              </div>
              <Switch checked={item.enabled} />
            </div>
          ))}
        </div>
      </div>
      <div className="surface-card p-5">
        <h4 className="font-semibold mb-3">Pinned TLS Certificates</h4>
        <div className="space-y-2">
          {cfg.pinnedTlsCerts.map((cert) => (
            <div key={cert} className="font-mono text-xs bg-[var(--muted)]/50 rounded-xl p-2 break-all">{cert}</div>
          ))}
        </div>
        <div className="mt-3 pt-3 border-t border-[var(--border)]">
          <div className="text-xs text-[var(--muted-foreground)]">Expected SDK code hash</div>
          <code className="font-mono text-xs break-all">{cfg.expectedCodeHash}</code>
        </div>
      </div>
      <div className="surface-card p-5">
        <h4 className="font-semibold mb-3">Known Debugger Processes ({cfg.knownDebuggerProcesses.length})</h4>
        <div className="flex flex-wrap gap-1.5">
          {cfg.knownDebuggerProcesses.map((p) => (
            <Badge key={p} variant="outline" className="rounded-full font-mono text-[10px] text-[var(--destructive)]">{p}</Badge>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── ZTNA Tab ───────────────────────────────────────────────────────────

function ZTNATab() {
  const cfg = ztnaConfig;
  return (
    <div className="space-y-4">
      <div className="surface-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Zero-Trust Network Access</h3>
          <Switch checked={cfg.enabled} />
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2"><Switch checked={cfg.deviceCertRequired} /> <span>Device certificate required</span></div>
          <div className="flex items-center gap-2"><Switch checked={cfg.geoAnomalyDetection} /> <span>Geo anomaly detection</span></div>
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--border)]">
          <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-2">Posture Checks</div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(cfg.postureChecks).map(([k, v]) => (
              <div key={k} className="flex items-center gap-2 text-sm">
                {v ? <CheckCircle2 className="size-4 text-[var(--success)]" /> : <AlertTriangle className="size-4 text-[var(--warning)]" />}
                <span className="capitalize">{k.replace(/([A-Z])/g, ' $1').trim()}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--border)]">
          <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-2">Step-Up Auth Actions</div>
          <div className="flex flex-wrap gap-1.5">
            {cfg.stepUpAuthActions.map((a) => (
              <Badge key={a} variant="outline" className="rounded-full text-[10px] text-[var(--warning)]">{a}</Badge>
            ))}
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--border)]">
          <div className="text-xs uppercase tracking-wider text-[var(--muted-foreground)] mb-2">Admin IP Allow-List</div>
          <div className="flex flex-wrap gap-1.5">
            {cfg.adminIpAllowList.map((ip) => (
              <Badge key={ip} variant="outline" className="rounded-full font-mono text-[10px]">{ip}</Badge>
            ))}
          </div>
        </div>
      </div>
      <div className="surface-card p-5">
        <h4 className="font-semibold mb-3">Trusted Devices</h4>
        <div className="space-y-2">
          {cfg.lastVerifiedDevices.map((d) => (
            <div key={d.deviceId} className={cn('flex items-center gap-3 rounded-2xl p-3', d.trusted ? 'bg-[color-mix(in_oklch,var(--success)_8%,transparent)]' : 'bg-[color-mix(in_oklch,var(--warning)_8%,transparent)]')}>
              <div className="flex-1">
                <div className="text-sm font-medium">{d.deviceName}</div>
                <div className="text-xs text-[var(--muted-foreground)]">{d.user} · posture {d.postureScore}</div>
              </div>
              <Badge variant="outline" className={cn('rounded-full text-[10px]', d.trusted ? 'text-[var(--success)]' : 'text-[var(--warning)]')}>
                {d.trusted ? 'Trusted' : 'Unverified'}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── AI Support Tab ─────────────────────────────────────────────────────

function AISupportTab() {
  const [selectedTicket, setSelectedTicket] = useState(supportTickets[0]?.id ?? '');
  const [result, setResult] = useState<ReturnType<typeof generateAutoResponse> | null>(null);
  const [loading, setLoading] = useState(false);

  async function analyze() {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/support/auto-respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ticketId: selectedTicket }),
      });
      const json = await res.json();
      setResult(json.data);
    } catch (e) {
      toast.error('Analysis failed', { description: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="surface-card p-5">
        <h3 className="font-semibold mb-2 flex items-center gap-2"><Brain className="size-4" /> AI Support Auto-Responder</h3>
        <p className="text-xs text-[var(--muted-foreground)] mb-4">Classifies tickets, detects sentiment, auto-responds to common questions, escalates frustrated customers.</p>
        <div className="flex gap-2 mb-4">
          <select value={selectedTicket} onChange={(e) => setSelectedTicket(e.target.value)} className="h-9 rounded-full bg-[var(--accent)] border-transparent px-3 text-sm flex-1">
            {supportTickets.map((t) => <option key={t.id} value={t.id}>{t.subject}</option>)}
          </select>
          <Button onClick={analyze} disabled={loading} className="rounded-full gap-2">
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />} Analyze
          </Button>
        </div>
      </div>
      {result && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <div className="surface-card p-4 grid grid-cols-2 gap-3">
            <div><div className="text-[10px] uppercase text-[var(--muted-foreground)]">Category</div><Badge variant="outline" className="rounded-full">{result.category}</Badge></div>
            <div><div className="text-[10px] uppercase text-[var(--muted-foreground)]">Sentiment</div><Badge variant="outline" className={cn('rounded-full', result.sentiment === 'angry' && 'text-[var(--destructive)]', result.sentiment === 'frustrated' && 'text-[var(--warning)]', result.sentiment === 'positive' && 'text-[var(--success)]')}>{result.sentiment}</Badge></div>
            <div><div className="text-[10px] uppercase text-[var(--muted-foreground)]">Confidence</div><div className="num-display text-sm">{(result.confidence * 100).toFixed(0)}%</div></div>
            <div><div className="text-[10px] uppercase text-[var(--muted-foreground)]">Action</div><Badge variant="outline" className={cn('rounded-full', result.escalateToHuman && 'text-[var(--warning)]')}>{result.escalateToHuman ? 'Escalate to human' : 'Auto-respond'}</Badge></div>
          </div>
          {result.autoResponse && (
            <div className="surface-card p-4">
              <div className="text-xs uppercase text-[var(--success)] mb-2 flex items-center gap-1"><CheckCircle2 className="size-3" /> Auto-Response (sent automatically)</div>
              <p className="text-sm">{result.autoResponse}</p>
            </div>
          )}
          <div className="surface-card p-4">
            <div className="text-xs uppercase text-[var(--muted-foreground)] mb-2">Suggested Response (for agent review)</div>
            <p className="text-sm">{result.suggestedResponse}</p>
            <div className="mt-3 pt-2 border-t border-[var(--border)] text-xs text-[var(--muted-foreground)]">{result.reason}</div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
