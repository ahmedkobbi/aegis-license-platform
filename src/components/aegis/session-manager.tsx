'use client';

import { useState } from 'react';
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
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDateTime, formatRelative } from '@/lib/format';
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

const MOCK_SESSIONS: Session[] = [
  { id: 'ses_001', deviceType: 'browser', deviceName: 'MacBook Pro 14"', os: 'macOS 15.2', browser: 'Chrome 131', ip: '203.0.113.42', location: 'Singapore', flag: '🇸🇬', lastActiveAt: new Date().toISOString(), createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(), isCurrent: true, authMethod: 'passkey' },
  { id: 'ses_002', deviceType: 'desktop', deviceName: 'Atlas Desktop App', os: 'Windows 11 Pro', browser: 'Electron 32', ip: '203.0.113.42', location: 'Singapore', flag: '🇸🇬', lastActiveAt: new Date(Date.now() - 15 * 60_000).toISOString(), createdAt: new Date(Date.now() - 5 * 86400_000).toISOString(), isCurrent: false, authMethod: 'device_grant' },
  { id: 'ses_003', deviceType: 'mobile', deviceName: 'iPhone 16 Pro', os: 'iOS 18.2', browser: 'Safari', ip: '203.0.113.43', location: 'Singapore', flag: '🇸🇬', lastActiveAt: new Date(Date.now() - 3 * 3600_000).toISOString(), createdAt: new Date(Date.now() - 7 * 86400_000).toISOString(), isCurrent: false, authMethod: 'passkey' },
  { id: 'ses_004', deviceType: 'browser', deviceName: 'Workstation', os: 'Ubuntu 24.04', browser: 'Firefox 133', ip: '203.0.113.45', location: 'Singapore', flag: '🇸🇬', lastActiveAt: new Date(Date.now() - 24 * 3600_000).toISOString(), createdAt: new Date(Date.now() - 14 * 86400_000).toISOString(), isCurrent: false, authMethod: 'totp' },
  { id: 'ses_005', deviceType: 'tablet', deviceName: 'iPad Pro 13"', os: 'iPadOS 18.2', browser: 'Safari', ip: '82.64.12.91', location: 'Paris, France', flag: '🇫🇷', lastActiveAt: new Date(Date.now() - 3 * 86400_000).toISOString(), createdAt: new Date(Date.now() - 21 * 86400_000).toISOString(), isCurrent: false, authMethod: 'passkey' },
];

const DEVICE_ICONS = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
  browser: Globe,
};

export function SessionManager() {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [sessions, setSessions] = useState(MOCK_SESSIONS);

  function revoke(id: string) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    toast.success('Session revoked', { description: 'The device will be signed out on its next request' });
  }

  function revokeAll() {
    const current = sessions.find((s) => s.isCurrent);
    setSessions(current ? [current] : []);
    toast.warning('Logged out everywhere', { description: 'All other sessions have been revoked' });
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
          onClick={revokeAll}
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
