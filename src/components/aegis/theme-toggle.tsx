'use client';

import { useTheme } from 'next-themes';
import { Sun, Moon, Monitor } from 'lucide-react';
import { LOCALE_FLAGS, LOCALE_LABELS } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale } from './locale-provider';
import { cn } from '@/lib/utils';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const { t } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full size-10 hover:bg-[var(--accent)]"
          aria-label={t('theme.toggle')}
        >
          <Sun className="size-5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute size-5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-2xl min-w-[160px]">
        <DropdownMenuItem onClick={() => setTheme('light')} className="rounded-xl gap-2 cursor-pointer">
          <Sun className="size-4" /> {t('theme.light')}
          {theme === 'light' && <span className="ms-auto size-1.5 rounded-full bg-[var(--primary)]" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme('dark')} className="rounded-xl gap-2 cursor-pointer">
          <Moon className="size-4" /> {t('theme.dark')}
          {theme === 'dark' && <span className="ms-auto size-1.5 rounded-full bg-[var(--primary)]" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme('system')} className="rounded-xl gap-2 cursor-pointer">
          <Monitor className="size-4" /> {t('theme.system')}
          {theme === 'system' && <span className="ms-auto size-1.5 rounded-full bg-[var(--primary)]" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LocaleSwitcher() {
  const { locale, setLocale, t } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="rounded-full h-10 px-3 gap-2 hover:bg-[var(--accent)]"
          aria-label={t('locale.switch')}
        >
          <GlobeIcon />
          <span className="text-sm font-medium hidden sm:inline">{locale.toUpperCase()}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-2xl min-w-[180px]">
        {(['en', 'fr', 'ar', 'ru', 'zh-Hans'] as const).map((l) => (
          <DropdownMenuItem
            key={l}
            onClick={() => setLocale(l)}
            className={cn('rounded-xl gap-3 cursor-pointer', l === locale && 'bg-[var(--accent)]')}
          >
            <span className="text-base">{LOCALE_FLAGS[l]}</span>
            <span className="flex-1">{LOCALE_LABELS[l]}</span>
            {l === 'ar' && <span className="text-[10px] uppercase text-[var(--muted-foreground)]">RTL</span>}
            {l === locale && <span className="size-1.5 rounded-full bg-[var(--primary)]" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function GlobeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

