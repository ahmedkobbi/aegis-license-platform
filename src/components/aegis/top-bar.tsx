'use client';

import { useEffect, useState } from 'react';
import { Search, Bell, LogOut, User2, ChevronDown, Fingerprint } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ThemeToggle, LocaleSwitcher } from './theme-toggle';
import { useLocale } from './locale-provider';
import { useAppStore } from '@/stores/app-store';
import { currentUser, currentOrg } from '@/lib/mock-data';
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
  licenses: 'nav.licenses',
  customers: 'nav.customers',
  machines: 'nav.machines',
  audit: 'nav.audit',
  wallet: 'nav.wallet',
  support: 'nav.support',
  settings: 'nav.settings',
};

export function TopBar() {
  const { t } = useLocale();
  const { view, signOut } = useAppStore();
  const [scrolled, setScrolled] = useState(false);

  // Glass-bar effect on scroll — One UI disappearing status bar pattern.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-30 h-16 flex items-center gap-3 px-4 sm:px-6 transition-colors',
        scrolled ? 'glass-bar border-b border-[var(--border)]' : 'bg-transparent'
      )}
    >
      {/* Page title */}
      <div className="flex-1 min-w-0 flex items-center gap-3">
        <h1 className="font-display font-bold text-lg sm:text-xl truncate">
          {t(NAV_KEY_FOR_VIEW[view])}
        </h1>
        <Badge variant="outline" className="hidden sm:inline-flex rounded-full border-[var(--border)] text-[var(--muted-foreground)] capitalize">
          {currentOrg.plan}
        </Badge>
      </div>

      {/* Search (decorative - real impl hits /v1/search) */}
      <div className="hidden lg:block w-72">
        <div className="relative">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <Input
            placeholder={t('common.search')}
            className="h-10 rounded-full bg-[var(--accent)] border-transparent ps-10 pe-4 focus-visible:bg-[var(--surface)] focus-visible:border-[var(--primary)]"
          />
          <kbd className="hidden xl:inline-flex absolute end-3 top-1/2 -translate-y-1/2 items-center gap-1 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--muted-foreground)]">
            Ctrl K
          </kbd>
        </div>
      </div>

      <LocaleSwitcher />
      <ThemeToggle />

      {/* Notifications */}
      <Button variant="ghost" size="icon" className="rounded-full size-10 hover:bg-[var(--accent)] relative" aria-label="Notifications">
        <Bell className="size-5" />
        <span className="absolute top-2 end-2 size-2 rounded-full bg-[var(--destructive)] ring-2 ring-[var(--surface)]" />
      </Button>

      {/* User menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-2 h-10 ps-1 pe-3 rounded-full hover:bg-[var(--accent)] transition-colors">
            <span className="size-8 rounded-full bg-gradient-to-br from-[#0074E4] to-[#0B5BB5] text-white grid place-items-center font-display font-bold text-sm">
              {currentUser.name.split(' ').map((n) => n[0]).join('')}
            </span>
            <span className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-sm font-medium">{currentUser.name}</span>
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase tracking-wide">{currentUser.role}</span>
            </span>
            <ChevronDown className="size-4 text-[var(--muted-foreground)] hidden sm:inline" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-2xl min-w-[240px] p-2">
          <DropdownMenuLabel className="rounded-xl">
            <div className="flex flex-col">
              <span className="text-sm font-medium">{currentUser.name}</span>
              <span className="text-xs text-[var(--muted-foreground)]">{currentUser.email}</span>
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
