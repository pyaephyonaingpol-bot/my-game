/**
 * Smoke checks for login / legal routes.
 * Run: node client/src/lib/nav.smoke.test.js
 */
import assert from 'node:assert/strict';
import { FOOTER_LINKS, LEGAL_SLUGS, matchRoute, normalizePath, PATHS } from './nav.js';
import { AGE_COPY, LEGAL_PAGES } from '../pages/siteContent.js';

assert.equal(normalizePath('/faq/'), '/faq');
assert.equal(normalizePath('/login?x=1'), '/login');
assert.equal(matchRoute('/').kind, 'login');
assert.equal(matchRoute('/login').kind, 'login');
assert.equal(matchRoute('/lobby').kind, 'app');
assert.equal(matchRoute('/faq').kind, 'legal');
assert.equal(matchRoute('/faq').slug, 'faq');
assert.equal(matchRoute('/nope').kind, 'unknown');

for (const slug of LEGAL_SLUGS) {
  assert.ok(LEGAL_PAGES[slug], `missing legal page ${slug}`);
  assert.equal(LEGAL_PAGES[slug].path, `/${slug === 'responsible-gaming' ? 'responsible-gaming' : slug}`);
}

assert.equal(LEGAL_PAGES.faq.faqs.length >= 6, true);
assert.equal(LEGAL_PAGES.terms.sections.length >= 8, true);
assert.equal(LEGAL_PAGES.privacy.sections.length >= 4, true);
assert.equal(LEGAL_PAGES.support.topics.length >= 5, true);
assert.equal(PATHS.terms, '/terms');
assert.equal(FOOTER_LINKS.length >= 6, true);
assert.equal(AGE_COPY.badge, '18+');
assert.match(AGE_COPY.adult, /18/);
assert.match(AGE_COPY.afterSignup, /after you create an account/i);
assert.doesNotMatch(AGE_COPY.body, /[\u1000-\u109F]/);

console.log('nav.smoke.test.js: ok');
