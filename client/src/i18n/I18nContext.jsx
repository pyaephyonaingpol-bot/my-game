import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { RTL_LOCALES, htmlLang, isLocale, localeMeta } from './locales.js';
import { detectLocale, translate, writeStoredLocale } from './i18n.js';

const I18nContext = createContext(null);

function applyDocumentLocale(locale) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = htmlLang(locale);
  html.dir = RTL_LOCALES.has(locale) ? 'rtl' : 'ltr';
  html.dataset.locale = locale;
}

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(() => detectLocale());

  useEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  const value = useMemo(() => {
    const setLocale = (code) => {
      if (!isLocale(code)) return;
      writeStoredLocale(code);
      setLocaleState(code);
      applyDocumentLocale(code);
    };
    return {
      locale,
      setLocale,
      t: (key) => translate(locale, key),
      meta: localeMeta(locale),
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
