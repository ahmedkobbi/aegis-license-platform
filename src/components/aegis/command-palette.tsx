'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { Command as CommandPrimitive } from 'cmdk';
import {
  Search,
  KeyRound,
  Users,
  MonitorSmartphone,
  Wallet,
  ScrollText,
  LifeBuoy,
  Settings,
  LayoutDashboard,
  Plus,
  Moon,
  Sun,
  Globe,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  UserCircle,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore, type ViewKey } from '@/stores/app-store';
import { useLocale } from './locale-provider';
import { useTheme } from 'next-themes';
import { LOCALES, LOCALE_LABELS, LOCALE_FLAGS, type Locale } from '@/lib/i18n';
import { toastSuccess as toastSuccessFn, toastInfo as toastInfoFn } from './toast';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { useMotionPrefs } from './motion-provider';

interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  group: 'Navigation' | 'Actions' | 'Settings' | 'Locale';
  keywords?: string[];
  run: () => void;
  shortcut?: string;
}

export function CommandPalette() {
  const { t } = useLocale();
  const { setTheme } = useTheme();
  const { setView, enterPortal } = useAppStore();
  const { reducedMotion } = useMotionPrefs();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  // Global hotkey: Cmd+K (mac) / Ctrl+K (other) to open.
  // Esc closes (handled by cmdk).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
      // "/" focuses search when not already in an input.
      if (e.key === '/' && !isTypingTarget(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commands = useMemo<CommandItem[]>(() => {
    const close = () => setOpen(false);
    const nav = (view: ViewKey) => () => {
      setView(view);
      close();
    };

    return [
      // Navigation
      { id: 'nav-overview', label: t('nav.dashboard'), icon: LayoutDashboard, group: 'Navigation', run: nav('overview'), shortcut: 'G D' },
      { id: 'nav-licenses', label: t('nav.licenses'), icon: KeyRound, group: 'Navigation', run: nav('licenses'), shortcut: 'G L' },
      { id: 'nav-customers', label: t('nav.customers'), icon: Users, group: 'Navigation', run: nav('customers'), shortcut: 'G C' },
      { id: 'nav-machines', label: t('nav.machines'), icon: MonitorSmartphone, group: 'Navigation', run: nav('machines'), shortcut: 'G M' },
      { id: 'nav-audit', label: t('nav.audit'), icon: ScrollText, group: 'Navigation', run: nav('audit'), shortcut: 'G A' },
      { id: 'nav-wallet', label: t('nav.wallet'), icon: Wallet, group: 'Navigation', run: nav('wallet'), shortcut: 'G W' },
      { id: 'nav-support', label: t('nav.support'), icon: LifeBuoy, group: 'Navigation', run: nav('support'), shortcut: 'G S' },
      { id: 'nav-settings', label: t('nav.settings'), icon: Settings, group: 'Navigation', run: nav('settings'), shortcut: 'G ,' },
      { id: 'nav-profile', label: 'Profile', icon: UserCircle, group: 'Navigation', run: nav('profile'), shortcut: 'G P', keywords: ['account', 'me', 'password', 'email'] },

      // Quick actions
      { id: 'act-issue-license', label: t('licenses.issue'), icon: Plus, group: 'Actions', run: () => { setView('licenses'); close(); setTimeout(() => toastInfoFn('Open the licenses view to issue'), 200); }, keywords: ['new', 'create', 'license'] },
      { id: 'act-deposit', label: t('wallet.addFunds'), icon: Wallet, group: 'Actions', run: () => { setView('wallet'); close(); } },
      { id: 'act-new-ticket', label: t('support.new'), icon: LifeBuoy, group: 'Actions', run: () => { setView('support'); close(); } },
      { id: 'act-portal', label: 'Open customer portal (demo)', icon: Users, group: 'Actions', run: () => { enterPortal('cus_001'); close(); toastSuccessFn('Viewing portal as Amelia Tan'); }, keywords: ['portal', 'customer', 'self-service', 'impersonate'] },

      // Settings
      { id: 'set-theme-light', label: t('theme.light'), icon: Sun, group: 'Settings', run: () => { setTheme('light'); close(); }, keywords: ['theme', 'appearance'] },
      { id: 'set-theme-dark', label: t('theme.dark'), icon: Moon, group: 'Settings', run: () => { setTheme('dark'); close(); }, keywords: ['theme', 'appearance'] },

      // Locale
      ...LOCALES.map<CommandItem>((l: Locale) => ({
        id: `loc-${l}`,
        label: `${LOCALE_FLAGS[l]} ${LOCALE_LABELS[l]}`,
        icon: Globe,
        group: 'Locale',
        run: () => {
          // Locale switch via custom event — the LocaleProvider listens.
          window.dispatchEvent(new CustomEvent('aegis:set-locale', { detail: l }));
          close();
          toastSuccessFn(`Locale: ${LOCALE_LABELS[l]}`);
        },
        keywords: [l, LOCALE_LABELS[l], 'language', l === 'ar' ? 'rtl' : ''],
      })),
    ];
  }, [t, setView, setTheme, enterPortal]);

  // Filter by query — supports fuzzy label + keyword match.
  const filtered = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase();
    return commands.filter((c) => {
      const haystack = `${c.label} ${c.group} ${(c.keywords ?? []).join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [commands, query]);

  // #11: Natural Language Query — when the query doesn't match any command
  // but looks like a question, show an NLQ suggestion.
  const [nlqResult, setNlqResult] = useState<{ response: string; action: { type: string; params: Record<string, unknown> } } | null>(null);
  useEffect(() => {
    if (!query.trim() || filtered.length > 0) { setNlqResult(null); return; }
    // Only trigger NLQ for queries > 3 chars that look like questions
    if (query.trim().length < 4) { setNlqResult(null); return; }
    const id = setTimeout(async () => {
      try {
        const res = await fetch('/api/v1/nlq/query', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query, execute: false }),
        });
        const json = await res.json();
        if (json.data?.success && json.data?.translatedApi) {
          setNlqResult({
            response: json.data.resultSummary ?? json.data.translatedApi,
            action: { type: 'navigate', params: { api: json.data.translatedApi } },
          });
        } else {
          setNlqResult(null);
        }
      } catch { setNlqResult(null); }
    }, 300);
    return () => clearTimeout(id);
  }, [query, filtered.length]);

  // Group filtered items preserving order.
  const grouped = useMemo(() => {
    const groups = new Map<string, CommandItem[]>();
    for (const c of filtered) {
      if (!groups.has(c.group)) groups.set(c.group, []);
      groups.get(c.group)!.push(c);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const handleRun = useCallback((cmd: CommandItem) => {
    cmd.run();
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="p-0 gap-0 overflow-hidden rounded-[28px] max-w-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-pop)]"
        // Prevent the default shadcn Dialog from stealing focus on close
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <CommandPrimitive
          className="flex flex-col"
          loop
          filter={(() => true) as any} // we filter manually for keyword support
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              (e as unknown as { defaultPrevented: boolean }).defaultPrevented = true;
              setOpen(false);
            }
          }}
        >
          {/* Search header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--border)]">
            <Search className="size-5 text-[var(--muted-foreground)] shrink-0" />
            <CommandPrimitive.Input
              value={query}
              onValueChange={setQuery}
              autoFocus
              placeholder="Type a command or search…"
              className="flex-1 bg-transparent text-base outline-none placeholder:text-[var(--muted-foreground)]"
            />
            <kbd className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] border border-[var(--border)] rounded-md px-1.5 py-0.5">
              Esc
            </kbd>
          </div>

          {/* Results list */}
          <CommandPrimitive.List className="max-h-[420px] overflow-y-auto scroll-soft p-2">
            <CommandPrimitive.Empty>
              <div className="py-10 text-center text-sm text-[var(--muted-foreground)]">
                No results for "<span className="text-[var(--foreground)] font-medium">{query}</span>"
                {nlqResult && (
                  <div className="mt-4 mx-4 p-3 rounded-2xl bg-[var(--accent)] text-start">
                    <div className="flex items-center gap-2 text-xs text-[var(--primary)] font-medium mb-1">
                      <span>AI</span> Natural Language Query
                    </div>
                    <p className="text-sm text-[var(--foreground)]">{nlqResult.response}</p>
                    {nlqResult.action.type === 'navigate' && (
                      <button
                        onClick={() => {
                          const view = nlqResult.action.params.view as string;
                          if (view) setView(view as any);
                          setOpen(false);
                        }}
                        className="mt-2 text-xs text-[var(--primary)] hover:underline font-medium"
                      >
                        Go to {String(nlqResult.action.params.view ?? '')} →
                      </button>
                    )}
                  </div>
                )}
              </div>
            </CommandPrimitive.Empty>

            {grouped.map(([group, items]) => (
              <CommandPrimitive.Group
                key={group}
                heading={group}
                className="mb-2 last:mb-0"
              >
                {items.map((cmd, idx) => (
                  <CommandPrimitive.Item
                    key={cmd.id}
                    value={cmd.id}
                    onSelect={() => handleRun(cmd)}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl px-3 py-2.5 cursor-pointer',
                      'data-[selected=true]:bg-[var(--accent)] data-[selected=true]:text-[var(--accent-foreground)]',
                      'outline-none transition-colors'
                    )}
                  >
                    <cmd.icon className="size-4 shrink-0 text-[var(--muted-foreground)] data-[selected=true]:text-[var(--accent-foreground)]" />
                    <span className="flex-1 text-sm">{cmd.label}</span>
                    {cmd.shortcut && (
                      <kbd className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] border border-[var(--border)] rounded-md px-1.5 py-0.5 font-mono">
                        {cmd.shortcut}
                      </kbd>
                    )}
                    <AnimatePresence>
                      {/* Active item indicator — direction-aware arrow */}
                      <motion.span
                        initial={reducedMotion ? false : { opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        className="hidden data-[selected=true]:flex"
                      >
                        <CornerDownLeft className="size-3.5 text-[var(--primary)]" />
                      </motion.span>
                    </AnimatePresence>
                    {/* Force-hide arrow except on selected — simplified by always rendering but invisible */}
                    <span className="size-3.5 shrink-0 -ms-3.5" aria-hidden />
                  </CommandPrimitive.Item>
                ))}
              </CommandPrimitive.Group>
            ))}
          </CommandPrimitive.List>

          {/* Footer hint bar */}
          <div className="flex items-center justify-between px-5 py-2.5 border-t border-[var(--border)] bg-[var(--canvas)] text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><ArrowUp className="size-3" /><ArrowDown className="size-3" /> navigate</span>
              <span className="flex items-center gap-1"><CornerDownLeft className="size-3" /> select</span>
              <span className="flex items-center gap-1">Esc close</span>
            </div>
            <span className="font-medium">Aegis · {commands.length} commands</span>
          </div>
        </CommandPrimitive>
      </DialogContent>
    </Dialog>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}
