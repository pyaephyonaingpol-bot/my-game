import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, localeMeta } from './locales.js';
import { useI18n } from './I18nContext.jsx';
import './LanguagePicker.css';

function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M3 12h18" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function LanguagePicker({ compact = false, className = '' }) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const current = localeMeta(locale);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`lang-picker ${open ? 'is-open' : ''} ${className}`.trim()} ref={rootRef}>
      <button
        type="button"
        className="lang-picker-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('chooseLanguage')}
        title={t('language')}
        onClick={() => setOpen((value) => !value)}
      >
        <GlobeIcon />
        {compact ? (
          <span className="lang-picker-code">{current.code}</span>
        ) : (
          <span className="lang-picker-name">{current.native}</span>
        )}
      </button>
      {open ? (
        <ul className="lang-picker-menu" role="listbox" aria-label={t('language')}>
          {LANGUAGES.map((lang) => (
            <li key={lang.code}>
              <button
                type="button"
                role="option"
                aria-selected={lang.code === locale}
                className={lang.code === locale ? 'is-active' : undefined}
                lang={lang.code}
                onClick={() => {
                  setLocale(lang.code);
                  setOpen(false);
                }}
              >
                <span className="lang-native">{lang.native}</span>
                <span className="lang-name">{lang.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
