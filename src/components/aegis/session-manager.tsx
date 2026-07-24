'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Monitor,
  Smartphone,
  Tablet,
  Globe,
  Clock,
  LogOut,
  Trash2,
  ShieldCheck,
  Fingerprint,
  Loader2,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDateTime, formatRelative } from '@/lib/format';
import { authedFetch } from '@/lib/auth-fetch';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Session & device management — per master spec §8.1:
 *   "Session/device management: list active sessions, revoke individually,
 *    'log out everywhere.'"
 *
 * Shows every active session (browser + desktop app + mobile) with:
 *   - Device type + OS + browser
 *   - IP address + geolocation
 *   - Last active timestamp
 *   - Whether it's the current session
 *   - Revoke button per session + "Log out everywhere" button
 */

interface Session {
  id: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'browser';
  deviceName: string;
  os: string;
  browser: string;
  ip: string;
  location: string;
  flag: string;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
  authMethod: 'passkey' | 'totp' | 'password' | 'device_grant';
}

const DEVICE_ICONS = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
  browser: Globe,
};

export function SessionManager() {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const qc = useQueryClient();

  // Fetch real sessions from the API
  const { data: sessions = [], isLoading } = useQuery<Session[]>({
    queryKey: ['auth-sessions'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/auth/sessions');
      if (!res.ok) return [];
      const json = await res.json();
      // Transform API sessions to the component's Session interface
      return (json.data?.sessions ?? []).map((s: any) => ({
        id: s.id,
        deviceType: s.deviceType ?? 'browser',
        deviceName: s.deviceName ?? s.userAgent ?? 'Unknown device',
        os: s.os ?? 'Unknown',
        browser: s.browser ?? 'Unknown',
        ip: s.ip ?? 'Unknown',
        location: s.location ?? 'Unknown',
        flag: s.flag ?? '🏴',
        lastActiveAt: s.lastActiveAt ?? s.updatedAt ?? new Date().toISOString(),
        createdAt: s.createdAt ?? new Date().toISOString(),
        isCurrent: s.isCurrent ?? false,
        authMethod: s.authMethod ?? 'password',
      }));
    },
    staleTime: 30_000,
  });

  const revokeSession = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await authedFetch(`/api/v1/auth/sessions?id=${sessionId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to revoke session');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auth-sessions'] });
      toast.success('Session revoked');
    },
    onError: () => toast.error('Failed to revoke session'),
  });

  const revokeAll = useMutation({
    mutationFn: async () => {
      const res = await authedFetch('/api/bff/auth/logout', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to log out');
    },
    onSuccess: () => {
      toast.success('Logged out of all sessions');
      window.location.href = '/login';
    },
  });

  function revoke(id: string) {
    revokeSession.mutate(id);
  }

  function handleRevokeAll() {
    revokeAll.mutate();
  }

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">Active sessions</h3>
            <p className="text-xs text-[var(--muted-foreground)]">
              {sessions.length} active session{sessions.length !== 1 ? 's' : ''} · revoke any you don't recognize
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          className="rounded-full gap-2 text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]"
          onClick={() => revokeAll.mutate()}
          disabled={sessions.length <= 1}
        >
          <LogOut className="size-4 flip-rtl" />
          <span className="hidden sm:inline">Log out everywhere</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <AnimatePresence>
          {sessions.map((session, i) => {
            const Icon = DEVICE_ICONS[session.deviceType];
            return (
              <motion.div
                key={session.id}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ delay: i * 0.03 }}
                className={cn(
                  'surface-card p-4 flex items-center gap-3',
                  session.isCurrent && 'border-2 border-[color-mix(in_oklch,var(--primary)_30%,transparent)]'
                )}
              >
                <div className={cn(
                  'size-10 rounded-2xl grid place-items-center shrink-0',
                  session.isCurrent
                    ? 'bg-[color-mix(in_oklch,var(--primary)_14%,transparent)] text-[var(--primary)]'
                    : 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                )}>
                  <Icon className="size-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">{session.deviceName}</span>
                    {session.isCurrent && (
                      <Badge variant="outline" className="rounded-full text-[10px] text-[var(--primary)] border-[color-mix(in_oklch,var(--primary)_30%,transparent)]">
                        This device
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] truncate">
                    {session.os} · {session.browser}
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-0.5 flex items-center gap-2">
                    <span>{session.flag} {session.location}</span>
                    <span>·</span>
                    <span className="font-mono">{session.ip}</span>
                  </div>
                  <div className="text-[10px] text-[var(--muted-foreground)] mt-0.5 flex items-center gap-2">
                    <Clock className="size-3" />
                    Active {formatRelative(session.lastActiveAt, locale)}
                    <span>·</span>
                    {session.authMethod === 'passkey' && <Fingerprint className="size-3 text-[var(--success)]" />}
                    <span className="capitalize">{session.authMethod}</span>
                  </div>
                </div>

                {!session.isCurrent && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 rounded-full text-[var(--muted-foreground)] hover:text-[var(--destructive)] shrink-0"
                    onClick={() => revoke(session.id)}
                    aria-label="Revoke session"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
