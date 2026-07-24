'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Activity, Cpu, Database, HardDrive, Wifi, Zap, AlertCircle,
  CheckCircle2, Clock, TrendingUp, Server, Globe,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Real-Time System Monitoring Dashboard
 *
 * Polls /api/health every 10s + displays:
 *   - System status (healthy/degraded/down)
 *   - Database latency
 *   - Feature availability (8 features)
 *   - Uptime + version
 *   - Auto-refresh with live indicator
 */

export function MonitoringDashboard() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['system-health'],
    queryFn: async () => {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error('Health check failed');
      return res.json();
    },
    refetchInterval: 10_000, // auto-refresh every 10s
    staleTime: 5_000,
  });

  const health = data?.data;
  const isHealthy = health?.status === 'healthy';
  const dbLatency = health?.checks?.database?.latencyMs ?? 0;
  const features = health?.checks?.features ?? {};

  const featureList = Object.entries(features)
    .filter(([key]) => key !== 'status')
    .map(([key, value]) => ({ key, available: value === 'available' || value === 'simulated', status: value as string }));

  return (
    <div className="space-y-4">
      {/* Status banner */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          'surface-card p-4 flex items-center justify-between',
          isHealthy ? 'border-l-4 border-l-green-500' : 'border-l-4 border-l-red-500',
        )}
      >
        <div className="flex items-center gap-3">
          <div className={cn(
            'size-12 rounded-2xl grid place-items-center',
            isHealthy ? 'bg-green-500/10' : 'bg-red-500/10',
          )}>
            {isHealthy ? (
              <CheckCircle2 className="size-6 text-green-500" />
            ) : (
              <AlertCircle className="size-6 text-red-500" />
            )}
          </div>
          <div>
            <div className="font-semibold text-lg capitalize">{health?.status ?? 'Unknown'}</div>
            <div className="text-xs text-muted-foreground">
              v{health?.version ?? '—'} · Uptime: {health?.uptime ?? '—'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Live indicator */}
          <div className="flex items-center gap-1.5">
            <span className={cn(
              'size-2 rounded-full',
              isFetching ? 'bg-orange-500 animate-pulse' : 'bg-green-500',
            )} />
            <span className="text-xs text-muted-foreground">
              {isFetching ? 'Refreshing…' : 'Live'}
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => refetch()}>
            <Activity className="size-4" />
            Refresh
          </Button>
        </div>
      </motion.div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <Database className="size-4 text-blue-500" />
              <Badge variant={dbLatency < 50 ? 'success' : dbLatency < 200 ? 'warning' : 'destructive'}>
                {dbLatency}ms
              </Badge>
            </div>
            <div className="text-2xl font-bold">{dbLatency}ms</div>
            <div className="text-xs text-muted-foreground">Database Latency</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <Server className="size-4 text-purple-500" />
              <Badge variant={isHealthy ? 'success' : 'destructive'}>
                {isHealthy ? 'Online' : 'Down'}
              </Badge>
            </div>
            <div className="text-2xl font-bold">{health?.uptime ?? '—'}</div>
            <div className="text-xs text-muted-foreground">Server Uptime</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <Zap className="size-4 text-orange-500" />
              <Badge variant="info">{featureList.filter(f => f.available).length}/{featureList.length}</Badge>
            </div>
            <div className="text-2xl font-bold">{featureList.filter(f => f.available).length}</div>
            <div className="text-xs text-muted-foreground">Features Available</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <Clock className="size-4 text-green-500" />
              <Badge variant="muted">10s</Badge>
            </div>
            <div className="text-2xl font-bold">{new Date(health?.timestamp ?? Date.now()).toLocaleTimeString()}</div>
            <div className="text-xs text-muted-foreground">Last Checked</div>
          </CardContent>
        </Card>
      </div>

      {/* Feature availability */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="size-4" /> Feature Availability
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-sm text-muted-foreground py-4 text-center">Loading…</div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {featureList.map((f) => (
                <div key={f.key} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30">
                  <span className={cn(
                    'size-2 rounded-full',
                    f.status === 'available' ? 'bg-green-500' :
                    f.status === 'simulated' ? 'bg-orange-500' : 'bg-gray-500',
                  )} />
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{f.key}</div>
                    <div className="text-xs text-muted-foreground capitalize">{f.status.replace('_', ' ')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* System info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Cpu className="size-4" /> System Information
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Version:</span>
            <span className="font-mono ms-2">{health?.version ?? '—'}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Timestamp:</span>
            <span className="font-mono ms-2">{health?.timestamp ? new Date(health.timestamp).toLocaleString() : '—'}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Database:</span>
            <span className="font-mono ms-2">{health?.checks?.database?.status ?? '—'}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Uptime:</span>
            <span className="font-mono ms-2">{health?.uptime ?? '—'}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
