import { DEFAULT_LOCALE, LANGUAGES, LOCALE_KEY, isLocale } from './locales.js';
import { STRING_KEYS, STRINGS } from './strings.js';

export function readStoredLocale(storage = globalThis.localStorage) {
  try {
    const stored = storage?.getItem?.(LOCALE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // private mode / node
  }
  return null;
}

export function writeStoredLocale(code, storage = globalThis.localStorage) {
  if (!isLocale(code)) return;
  try {
    storage?.setItem?.(LOCALE_KEY, code);
  } catch {
    // ignore
  }
}

export function matchNavigatorLocale(tag) {
  if (!tag) return null;
  if (isLocale(tag)) return tag;
  const lower = String(tag).toLowerCase();
  if (
    lower.startsWith('zh-hant') ||
    lower.startsWith('zh-tw') ||
    lower.startsWith('zh-hk') ||
    lower.startsWith('zh-mo')
  ) {
    return 'zh-TW';
  }
  if (lower.startsWith('zh')) return 'zh';
  if (lower.startsWith('pt')) return 'pt';
  const base = lower.split('-')[0];
  if (base === 'tl') return 'fil';
  if (isLocale(base)) return base;
  return null;
}

export function detectLocale({ stored, languages } = {}) {
  const fromStore = stored === undefined ? readStoredLocale() : stored;
  if (isLocale(fromStore)) return fromStore;
  const list =
    languages ||
    (typeof navigator !== 'undefined'
      ? [navigator.language, ...(navigator.languages || [])]
      : []);
  for (const tag of list) {
    const matched = matchNavigatorLocale(tag);
    if (matched) return matched;
  }
  return DEFAULT_LOCALE;
}

export function translate(locale, key) {
  const pack = STRINGS[locale] || STRINGS.en;
  return pack[key] ?? STRINGS.en[key] ?? String(key);
}

export function missingKeys(locale) {
  const pack = STRINGS[locale] || {};
  return STRING_KEYS.filter((key) => pack[key] == null || pack[key] === '');
}

export { LANGUAGES, STRING_KEYS, STRINGS };
