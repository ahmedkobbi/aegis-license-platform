'use client';

import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  KeyRound,
  Users,
  MonitorSmartphone,
  ScrollText,
  Wallet,
  LifeBuoy,
  Settings,
  Gauge,
  Layers,
  GitBranch,
  MonitorCog,
  CreditCard,
  TrendingUp,
  Brain,
  Shield,
  Box,
  Activity,
  UserCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AegisMark } from './aegis-mark';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAppStore, type ViewKey } from '@/stores/app-store';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { CURRENT_ORG } from '@/lib/hooks';

interface NavItem {
  key: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'overview' | 'commerce' | 'security' | 'system';
  badge?: number;
}

export function Sidebar() {
  const { t, dir } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const { view, setView } = useAppStore();
  const [collapsed, setCollapsed] = useState(false);

  const items: NavItem[] = [
    { key: 'overview', label: t('nav.dashboard'), icon: LayoutDashboard, group: 'overview' },
    { key: 'revenue', label: 'Revenue', icon: TrendingUp, group: 'overview' },
    { key: 'intelligence', label: 'Intelligence', icon: Brain, group: 'overview' },
    { key: 'licenses', label: t('nav.licenses'), icon: KeyRound, group: 'overview', badge: 15 },
    { key: 'lifecycle', label: 'Lifecycle', icon: GitBranch, group: 'overview' },
    { key: 'customers', label: t('nav.customers'), icon: Users, group: 'overview', badge: 12 },
    { key: 'usage', label: 'Usage', icon: Gauge, group: 'overview' },
    { key: 'entitlements', label: 'Entitlements', icon: Layers, group: 'overview' },
    { key: 'machines', label: t('nav.machines'), icon: MonitorSmartphone, group: 'security', badge: 17 },
    { key: 'sessions', label: 'Sessions', icon: MonitorCog, group: 'security' },
    { key: 'audit', label: t('nav.audit'), icon: ScrollText, group: 'security' },
    { key: 'wallet', label: t('nav.wallet'), icon: Wallet, group: 'commerce' },
    { key: 'dunning', label: 'Dunning', icon: CreditCard, group: 'commerce' },
    { key: 'support', label: t('nav.support'), icon: LifeBuoy, group: 'commerce', badge: 3 },
    { key: 'enterprise', label: 'Enterprise', icon: Shield, group: 'system' },
    { key: 'modules', label: 'Modules', icon: Box, group: 'system', badge: 28 },
    { key: 'monitoring', label: 'Monitoring', icon: Activity, group: 'system' },
    { key: 'settings', label: t('nav.settings'), icon: Settings, group: 'system' },
    { key: 'profile', label: 'Profile', icon: UserCircle, group: 'system' },
  ];

  const groups: { key: NavItem['group']; label: string }[] = [
    { key: 'overview', label: t('nav.group.overview') },
    { key: 'security', label: t('nav.group.security') },
    { key: 'commerce', label: t('nav.group.commerce') },
    { key: 'system', label: t('nav.group.system') },
  ];

  const collapseIcon = collapsed ? (dir === 'rtl' ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />) : (dir === 'rtl' ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />);

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 76 : 264 }}
      transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}
      className="hidden md:flex flex-col shrink-0 h-screen sticky top-0 bg-[var(--sidebar)] border-e border-[var(--sidebar-border)]"
    >
      {/* Brand */}
      <div className={cn('flex items-center gap-3 h-16 px-4', collapsed && 'justify-center')}>
        <AegisMark size={collapsed ? 32 : 36} />
        {!collapsed && (
          <div className="min-w-0">
            <div className="font-display font-extrabold text-lg leading-none truncate">{t('app.name')}</div>
            <div className="text-xs text-[var(--muted-foreground)] truncate">{CURRENT_ORG.name}</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto scroll-soft px-3 py-4 space-y-6">
        {groups.map((group) => {
          const groupItems = items.filter((i) => i.group === group.key);
          if (groupItems.length === 0) return null;
          return (
            <div key={group.key}>
              {!collapsed && (
                <div className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  {group.label}
                </div>
              )}
              <ul className="space-y-1">
                {groupItems.map((item) => {
                  const active = view === item.key;
                  return (
                    <li key={item.key}>
                      <button
                        onClick={() => setView(item.key)}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          'group relative w-full flex items-center gap-3 rounded-2xl px-3 h-11 text-sm font-medium transition-colors',
                          active
                            ? 'bg-[var(--sidebar-accent)] text-[var(--sidebar-accent-foreground)]'
                            : 'text-[var(--sidebar-foreground)] hover:bg-[var(--sidebar-accent)]/60',
                          collapsed && 'justify-center'
                        )}
                      >
                        {/* Active indicator — direction-aware */}
                        {active && (
                          <motion.span
                            layoutId="sidebar-active-indicator"
                            className={cn(
                              'absolute top-1/2 -translate-y-1/2 h-6 w-1 rounded-full bg-[var(--sidebar-primary)]',
                              dir === 'rtl' ? 'right-0' : 'left-0'
                            )}
                            transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
                          />
                        )}
                        <item.icon className="size-5 shrink-0" />
                        {!collapsed && <span className="flex-1 text-start truncate">{item.label}</span>}
                        {!collapsed && item.badge !== undefined && (
                          <span className="text-xs tnum rounded-full bg-[var(--sidebar-accent)] text-[var(--sidebar-accent-foreground)] px-2 py-0.5">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <div className="p-3 border-t border-[var(--sidebar-border)]">
        <Button
          variant="ghost"
          onClick={() => setCollapsed((v) => !v)}
          className="w-full rounded-2xl h-10 gap-2"
          aria-label="Collapse sidebar"
        >
          {collapseIcon}
          {!collapsed && <span className="text-sm">Collapse</span>}
        </Button>
      </div>
    </motion.aside>
  );
}

// Mobile bottom-nav (One UI bottom-anchored primary actions on narrow viewports)
export function MobileNav() {
  const { t } = useLocale();
  const { view, setView } = useAppStore();

  const items: { key: ViewKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'overview', label: t('nav.dashboard'), icon: LayoutDashboard },
    { key: 'licenses', label: t('nav.licenses'), icon: KeyRound },
    { key: 'machines', label: t('nav.machines'), icon: MonitorSmartphone },
    { key: 'settings', label: t('nav.settings'), icon: Settings },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 glass-bar border-t border-[var(--border)] pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-4 h-16">
        {items.map((item) => {
          const active = view === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setView(item.key)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 text-[10px] font-medium',
                active ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'
              )}
            >
              <item.icon className="size-5" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
