'use client';

import { useEffect, useState } from 'react';
import { Search, LogOut, User2, ChevronDown, Fingerprint, Command } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle, LocaleSwitcher } from './theme-toggle';
import { NotificationCenter } from './notification-center';
import { useLocale } from './locale-provider';
import { useAppStore } from '@/stores/app-store';
import { CURRENT_USER, CURRENT_ORG } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import type { TranslationKey } from '@/lib/i18n';
import type { ViewKey } from '@/stores/app-store';

const NAV_KEY_FOR_VIEW: Record<ViewKey, TranslationKey> = {
  overview: 'nav.dashboard',
  revenue: 'nav.dashboard',
  intelligence: 'nav.dashboard',
  licenses: 'nav.licenses',
  lifecycle: 'nav.licenses',
  dunning: 'nav.wallet',
  customers: 'nav.customers',
  machines: 'nav.machines',
  audit: 'nav.audit',
  wallet: 'nav.wallet',
  usage: 'nav.dashboard',
  entitlements: 'nav.dashboard',
  sessions: 'nav.settings',
  support: 'nav.support',
  enterprise: 'nav.settings',
  modules: 'nav.settings',
  monitoring: 'nav.settings',
  settings: 'nav.settings',
  profile: 'nav.settings',
};

export function TopBar() {
  const { t } = useLocale();
  const { view, signOut } = useAppStore();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);

  // Glass-bar effect + auto-hide on scroll-down / reappear on scroll-up
  // Per master spec §6.1: "the top bar blurs/fades on scroll rather than
  // sitting on a hard divider, and can auto-hide on scroll-down / reappear
  // on scroll-up (mirrors One UI's disappearing status/nav bars)."
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 4);
      // Auto-hide: hide when scrolling down past 80px, show when scrolling up
      if (y > lastY && y > 80) {
        setHidden(true);
      } else {
        setHidden(false);
      }
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Open the command palette from the search box click.
  const openPalette = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: false }));
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-30 h-16 flex items-center gap-3 px-4 sm:px-6 transition-all duration-300',
        scrolled ? 'glass-bar border-b border-[var(--border)]' : 'bg-transparent',
        hidden && '-translate-y-full opacity-0 pointer-events-none'
      )}
    >
      {/* Page title */}
      <div className="flex-1 min-w-0 flex items-center gap-3">
        <h1 className="font-display font-bold text-lg sm:text-xl truncate">
          {t(NAV_KEY_FOR_VIEW[view])}
        </h1>
        <Badge variant="outline" className="hidden sm:inline-flex rounded-full border-[var(--border)] text-[var(--muted-foreground)] capitalize">
          {CURRENT_ORG.plan}
        </Badge>
      </div>

      {/* Search — opens the command palette (Cmd+K on macOS / Ctrl+K elsewhere) */}
      <button
        onClick={openPalette}
        className="hidden lg:flex items-center gap-3 w-72 h-10 rounded-full bg-[var(--accent)] border border-transparent ps-4 pe-3 text-sm text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)] transition-colors"
        aria-label="Open command palette"
      >
        <Search className="size-4" />
        <span className="flex-1 text-start">{t('common.search')}…</span>
        <kbd className="hidden xl:inline-flex items-center gap-0.5 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--muted-foreground)] font-mono">
          {typeof navigator !== 'undefined' && navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl'} K
        </kbd>
      </button>

      {/* Mobile search — icon button that opens the palette */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden rounded-full size-10 hover:bg-[var(--accent)]"
        onClick={openPalette}
        aria-label="Search"
      >
        <Command className="size-5" />
      </Button>

      <LocaleSwitcher />
      <ThemeToggle />

      {/* Notifications — full dropdown panel */}
      <NotificationCenter />

      {/* User menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-2 h-10 ps-1 pe-3 rounded-full hover:bg-[var(--accent)] transition-colors">
            <span className="size-8 rounded-full bg-gradient-to-br from-[#0074E4] to-[#0B5BB5] text-white grid place-items-center font-display font-bold text-sm">
              {CURRENT_USER.name.split(' ').map((n) => n[0]).join('')}
            </span>
            <span className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-sm font-medium">{CURRENT_USER.name}</span>
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase tracking-wide">{CURRENT_USER.role}</span>
            </span>
            <ChevronDown className="size-4 text-[var(--muted-foreground)] hidden sm:inline" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-2xl min-w-[240px] p-2">
          <DropdownMenuLabel className="rounded-xl">
            <div className="flex flex-col">
              <span className="text-sm font-medium">{CURRENT_USER.name}</span>
              <span className="text-xs text-[var(--muted-foreground)]">{CURRENT_USER.email}</span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="rounded-xl gap-2 cursor-pointer">
            <Fingerprint className="size-4 text-[var(--success)]" />
            <div className="flex flex-col">
              <span className="text-sm">Passkey enrolled</span>
              <span className="text-[10px] text-[var(--muted-foreground)]">Primary sign-in</span>
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem className="rounded-xl gap-2 cursor-pointer">
            <User2 className="size-4" />
            Profile
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={signOut} className="rounded-xl gap-2 cursor-pointer text-[var(--destructive)] focus:text-[var(--destructive)]">
            <LogOut className="size-4 flip-rtl" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
