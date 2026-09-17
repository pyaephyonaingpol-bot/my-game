/** Languages the sign-in / legal chrome can switch into. */
export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'my', name: 'Burmese', native: 'မြန်မာ' },
  { code: 'zh', name: 'Chinese (Simplified)', native: '简体中文' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', native: '繁體中文' },
  { code: 'th', name: 'Thai', native: 'ไทย' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'ne', name: 'Nepali', native: 'नेपाली' },
  { code: 'id', name: 'Indonesian', native: 'Indonesia' },
  { code: 'ms', name: 'Malay', native: 'Melayu' },
  { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'km', name: 'Khmer', native: 'ខ្មែរ' },
  { code: 'lo', name: 'Lao', native: 'ລາວ' },
  { code: 'fil', name: 'Filipino', native: 'Filipino' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'ar', name: 'Arabic', native: 'العربية', dir: 'rtl' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
];

export const DEFAULT_LOCALE = 'en';
export const LOCALE_KEY = 'skmLocale';
export const RTL_LOCALES = new Set(LANGUAGES.filter((l) => l.dir === 'rtl').map((l) => l.code));

export function isLocale(code) {
  return LANGUAGES.some((l) => l.code === code);
}

export function localeMeta(code) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export function htmlLang(code) {
  return String(code || 'en').split('-')[0];
}
