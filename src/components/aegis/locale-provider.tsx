'use client';

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { translations, type Locale, type TranslationKey } from '@/lib/i18n';

interface LocaleContextValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  setLocale: (l: Locale) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => any;
  tn: (key: TranslationKey, count: number, vars?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

const STORAGE_KEY = 'aegis.locale';

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEY, l);
  }, []);

  // Hydrate from localStorage or browser preference on mount.
  useEffect(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (stored && (stored === 'en' || stored === 'fr' || stored === 'ar' || stored === 'ru' || stored === 'zh-Hans')) {
      setLocaleState(stored);
      return;
    }
    if (typeof navigator !== 'undefined') {
      const nav = navigator.language.toLowerCase();
      if (nav.startsWith('ar')) setLocaleState('ar');
      else if (nav.startsWith('fr')) setLocaleState('fr');
      else if (nav.startsWith('ru')) setLocaleState('ru');
      else if (nav.startsWith('zh')) setLocaleState('zh-Hans');
    }
  }, []);

  // Reflect locale on <html> for proper RTL rendering and screen readers.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale]);

  // Listen for cross-component locale changes (e.g., from the command palette).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Locale>).detail;
      if (detail && (detail === 'en' || detail === 'fr' || detail === 'ar' || detail === 'ru' || detail === 'zh-Hans')) {
        setLocale(detail);
      }
    };
    window.addEventListener('aegis:set-locale', handler);
    return () => window.removeEventListener('aegis:set-locale', handler);
  }, [setLocale]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      const catalog = translations[locale] ?? translations.en;
      let template = catalog[key] ?? translations.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          template = String(template).replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return template;
    },
    [locale]
  );

  // ICU-ish pluralization — supports the six Arabic plural forms.
  const tn = useCallback(
    (key: TranslationKey, count: number, vars?: Record<string, string | number>) => {
      const catalog = translations[locale] ?? translations.en;
      const entry = catalog[key];
      let template: string;
      if (typeof entry === 'string') {
        template = entry;
      } else if (entry && typeof entry === 'object') {
        const plural = pickPlural(locale, count);
        template = entry[plural] ?? entry['other'] ?? (translations.en[key] as any)?.['other'] ?? key;
      } else {
        template = key;
      }
      const allVars = { ...vars, count: String(count) };
      for (const [k, v] of Object.entries(allVars)) {
        template = String(template).replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
      return template;
    },
    [locale]
  );

  const value: LocaleContextValue = {
    locale,
    dir: locale === 'ar' ? 'rtl' : 'ltr',
    setLocale,
    t,
    tn,
  };

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider');
  return ctx;
}

/**
 * Plural form selection — supports en/fr/ru (3-form) and ar (6-form) per CLDR.
 * See Section 8.13 of the master spec — Arabic has six grammatical plural forms.
 */
function pickPlural(locale: Locale, count: number): PluralForm {
  const abs = Math.abs(count);
  switch (locale) {
    case 'ar': {
      const mod100 = abs % 100;
      if (count === 0) return 'zero';
      if (count === 1) return 'one';
      if (count === 2) return 'two';
      if (mod100 >= 3 && mod100 <= 10) return 'few';
      if (mod100 >= 11 && mod100 <= 99) return 'many';
      return 'other';
    }
    case 'ru': {
      const mod10 = abs % 10;
      const mod100 = abs % 100;
      if (count === 0) return 'zero';
      if (mod10 === 1 && mod100 !== 11) return 'one';
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'few';
      return 'many';
    }
    case 'fr':
      return count === 0 || count === 1 ? 'one' : 'other';
    default:
      return count === 1 ? 'one' : 'other';
  }
}

type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';
