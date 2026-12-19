import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { LocaleCode } from '../types/cognitive';
import { getLocale, type LocaleDictionary } from '../locales';

const DEVICE_LANG_KEY = 'brain_gym_lang_v1';

interface LanguageContextValue {
  locale: LocaleCode;
  isHindi: boolean;
  t: LocaleDictionary;
  setLocale: (next: LocaleCode) => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  locale: 'en',
  isHindi: false,
  t: getLocale('en'),
  setLocale: () => {},
});

export function readStoredDeviceLocale(fallback: LocaleCode = 'en'): LocaleCode {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(DEVICE_LANG_KEY);
    if (raw === 'hi' || raw === 'en') return raw;
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

export const LanguageProvider: React.FC<{
  initialLocale?: LocaleCode;
  onPersistLocale?: (next: LocaleCode) => void;
  children: React.ReactNode;
}> = ({ initialLocale = 'en', onPersistLocale, children }) => {
  const [locale, setLocaleState] = useState<LocaleCode>(() =>
    readStoredDeviceLocale(initialLocale)
  );

  // Keep synced if storage settings load a different locale explicitly
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(DEVICE_LANG_KEY);
        if (!saved && (initialLocale === 'hi' || initialLocale === 'en')) {
          setLocaleState(initialLocale);
        }
      } catch {
        // Ignore private browsing storage restrictions
      }
    }
  }, [initialLocale]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dataset.locale = locale;
    }
  }, [locale]);

  const setLocale = useCallback(
    (next: LocaleCode) => {
      setLocaleState(next);
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(DEVICE_LANG_KEY, next);
        }
      } catch {
        // Ignore storage write errors
      }
      onPersistLocale?.(next);
    },
    [onPersistLocale]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      isHindi: locale === 'hi',
      t: getLocale(locale),
      setLocale,
    }),
    [locale, setLocale]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
