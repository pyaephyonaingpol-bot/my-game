/**
 * Smoke checks for sign-in / chrome i18n.
 * Run: node client/src/i18n/i18n.smoke.test.js
 */
import assert from 'node:assert/strict';
import { FOOTER_LINKS } from '../lib/nav.js';
import {
  detectLocale,
  matchNavigatorLocale,
  missingKeys,
  readStoredLocale,
  translate,
  writeStoredLocale,
} from './i18n.js';
import { DEFAULT_LOCALE, LANGUAGES, LOCALE_KEY, RTL_LOCALES, isLocale } from './locales.js';
import { STRING_KEYS, STRINGS } from './strings.js';

assert.equal(LANGUAGES.length, 25);
assert.equal(isLocale('en'), true);
assert.equal(isLocale('zh-TW'), true);
assert.equal(isLocale('xx'), false);
assert.equal(DEFAULT_LOCALE, 'en');
assert.equal(RTL_LOCALES.has('ar'), true);
assert.equal(RTL_LOCALES.has('en'), false);

assert.ok(STRING_KEYS.includes('enterTables'));

for (const lang of LANGUAGES) {
  assert.ok(STRINGS[lang.code], `missing pack ${lang.code}`);
  const missing = missingKeys(lang.code);
  assert.deepEqual(missing, [], `${lang.code} missing ${missing.join(',')}`);
  for (const key of STRING_KEYS) {
    assert.doesNotMatch(String(STRINGS[lang.code][key]), /\uFFFD/, `${lang.code}.${key} has replacement char`);
  }
}

assert.equal(translate('my', 'signIn'), STRINGS.my.signIn);
assert.equal(translate('nope', 'signIn'), STRINGS.en.signIn);
assert.equal(translate('en', 'missing-key'), 'missing-key');
assert.match(translate('zh', 'continueGoogle'), /Google/);
assert.match(translate('ar', 'chooseLanguage'), /\S/);

assert.equal(matchNavigatorLocale('zh-Hant-TW'), 'zh-TW');
assert.equal(matchNavigatorLocale('zh-CN'), 'zh');
assert.equal(matchNavigatorLocale('pt-BR'), 'pt');
assert.equal(matchNavigatorLocale('tl-PH'), 'fil');
assert.equal(matchNavigatorLocale('ar-EG'), 'ar');
assert.equal(matchNavigatorLocale('en-US'), 'en');

const store = {
  data: new Map(),
  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  },
  setItem(key, value) {
    this.data.set(key, String(value));
  },
};

assert.equal(detectLocale({ stored: null, languages: ['xx', 'my-MM'] }), 'my');
writeStoredLocale('th', store);
assert.equal(store.data.get(LOCALE_KEY), 'th');
assert.equal(readStoredLocale(store), 'th');
assert.equal(detectLocale({ stored: 'ja', languages: ['en'] }), 'ja');

for (const link of FOOTER_LINKS) {
  assert.ok(STRING_KEYS.includes(link.key), `footer key ${link.key}`);
}

console.log('i18n.smoke.test.js: ok');
