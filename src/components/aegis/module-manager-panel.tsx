'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Loader2, CheckCircle2, XCircle, AlertTriangle, Activity,
  Settings, RefreshCw, Lock, ChevronRight, Box,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const CATEGORY_META: Record<string, { label: string; color: string; icon: any }> = {
  core: { label: 'Core', color: 'text-blue-500', icon: Box },
  security: { label: 'Security', color: 'text-red-500', icon: Lock },
  billing: { label: 'Billing', color: 'text-green-500', icon: Settings },
  intelligence: { label: 'Intelligence', color: 'text-purple-500', icon: Activity },
  integration: { label: 'Integration', color: 'text-orange-500', icon: Settings },
  developer: { label: 'Developer', color: 'text-cyan-500', icon: Settings },
};

const HEALTH_META: Record<string, { label: string; variant: string; icon: any }> = {
  healthy: { label: 'Healthy', variant: 'success', icon: CheckCircle2 },
  degraded: { label: 'Degraded', variant: 'warning', icon: AlertTriangle },
  down: { label: 'Down', variant: 'destructive', icon: XCircle },
  unknown: { label: 'Unknown', variant: 'muted', icon: Activity },
};

export function ModuleManagerPanel() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['modules'],
    queryFn: async () => {
      const res = await fetch('/api/v1/modules');
      const json = await res.json();
      return json.data;
    },
  });

  const toggle = useMutation({
    mutationFn: async (input: { key: string; enabled: boolean }) => {
      const res = await fetch('/api/v1/modules', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message ?? 'Failed');
      }
      return res.json();
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['modules'] });
      toast.success(vars.enabled ? 'Module activated' : 'Module deactivated', {
        description: _data?.data?.name,
      });
    },
    onError: (e) => toast.error('Failed', { description: (e as Error).message }),
  });

  const healthCheck = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/v1/modules/health', { method: 'POST' });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['modules'] });
      toast.success('Health check complete');
    },
  });

  const modules = data?.modules ?? [];
  const summary = data?.summary;

  const filtered = modules.filter((m: any) => {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || m.key.includes(q);
    }
    return true;
  });

  // Group by category
  const grouped: Record<string, any[]> = filtered.reduce((acc: Record<string, any[]>, m: any) => {
    if (!acc[m.category]) acc[m.category] = [];
    acc[m.category].push(m);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold">{summary.total}</div>
            <div className="text-xs text-muted-foreground">Total Modules</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-green-500">{summary.enabled}</div>
            <div className="text-xs text-muted-foreground">Active</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-muted-foreground">{summary.disabled}</div>
            <div className="text-xs text-muted-foreground">Inactive</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-green-500">{summary.healthy}</div>
            <div className="text-xs text-muted-foreground">Healthy</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-orange-500">{summary.degraded}</div>
            <div className="text-xs text-muted-foreground">Degraded</div>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <div className="text-2xl font-bold text-red-500">{summary.down}</div>
            <div className="text-xs text-muted-foreground">Down</div>
          </CardContent></Card>
        </div>
      )}

      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search modules…"
            className="h-10 rounded-full bg-muted/50 border-transparent ps-10"
          />
        </div>
        <div className="flex gap-1 flex-wrap">
          {['all', 'core', 'security', 'billing', 'intelligence', 'integration', 'developer'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-colors',
                categoryFilter === cat
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted',
              )}
            >
              {cat}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => healthCheck.mutate()} disabled={healthCheck.isPending}>
          {healthCheck.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Health Check
        </Button>
      </div>

      {/* Module cards grouped by category */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([category, mods]) => {
            const meta = CATEGORY_META[category] ?? CATEGORY_META.core;
            const Icon = meta.icon;
            return (
              <div key={category}>
                <div className="flex items-center gap-2 mb-3">
                  <Icon className={cn('size-4', meta.color)} />
                  <h3 className="text-sm font-semibold capitalize">{meta.label}</h3>
                  <span className="text-xs text-muted-foreground">({mods.length})</span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {mods.map((m: any) => {
                    const health = HEALTH_META[m.healthStatus] ?? HEALTH_META.unknown;
                    const HealthIcon = health.icon;
                    const isExpanded = expandedKey === m.key;
                    const isCore = m.category === 'core';

                    return (
                      <motion.div
                        key={m.key}
                        layout
                        initial={false}
                        animate={{ opacity: 1 }}
                        className={cn(
                          'surface-card p-4 transition-all',
                          !m.enabled && 'opacity-60',
                          isExpanded && 'ring-2 ring-primary/30',
                        )}
                      >
                        <div className="flex items-start gap-3">
                          {/* Toggle */}
                          <div className="pt-1">
                            <Switch
                              checked={m.enabled}
                              disabled={isCore || toggle.isPending}
                              onCheckedChange={(checked) => toggle.mutate({ key: m.key, enabled: checked })}
                            />
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-sm">{m.name}</span>
                              {isCore && (
                                <Badge variant="muted" className="text-xs">
                                  <Lock className="size-3 mr-1" /> Core
                                </Badge>
                              )}
                              <Badge variant={health.variant as any} className="text-xs">
                                <HealthIcon className="size-3 mr-1" />
                                {health.label}
                              </Badge>
                              {!m.envReady && m.enabled && (
                                <Badge variant="destructive" className="text-xs">
                                  Missing env vars
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{m.description}</p>

                            {/* Expanded details */}
                            <AnimatePresence>
                              {isExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  className="overflow-hidden"
                                >
                                  <div className="mt-3 space-y-2 text-xs">
                                    {m.healthMessage && (
                                      <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground">Health:</span>
                                        <span>{m.healthMessage}</span>
                                      </div>
                                    )}
                                    {m.lastCheckedAt && (
                                      <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground">Last checked:</span>
                                        <span>{new Date(m.lastCheckedAt).toLocaleString()}</span>
                                      </div>
                                    )}
                                    {m.requiredEnvVars.length > 0 && (
                                      <div>
                                        <span className="text-muted-foreground">Required env vars:</span>
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {m.requiredEnvVars.map((v: string) => (
                                            <code key={v} className={cn(
                                              'px-1.5 py-0.5 rounded text-xs font-mono',
                                              m.missingEnvVars.includes(v) ? 'bg-red-500/15 text-red-500' : 'bg-green-500/15 text-green-500',
                                            )}>
                                              {v}
                                            </code>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                    {m.dependencies.length > 0 && (
                                      <div>
                                        <span className="text-muted-foreground">Depends on:</span>
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {m.dependencies.map((d: string) => (
                                            <Badge key={d} variant="outline" className="text-xs">{d}</Badge>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Expand button */}
                          <button
                            onClick={() => setExpandedKey(isExpanded ? null : m.key)}
                            className="text-muted-foreground hover:text-foreground transition-colors pt-1"
                          >
                            <ChevronRight className={cn('size-4 transition-transform', isExpanded && 'rotate-90')} />
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
