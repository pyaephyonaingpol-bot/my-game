/**
 * Smoke checks for Google / Supabase auth wiring (no live network).
 * Run: node client/src/auth/auth.smoke.test.js
 */
import assert from 'node:assert/strict';

function displayNameFromUser(user) {
  const meta = user?.user_metadata || {};
  return (
    meta.full_name ||
    meta.name ||
    meta.user_name ||
    (user?.email ? user.email.split('@')[0] : null) ||
    `Player-${(user?.id || '').slice(0, 4)}`
  );
}

function getAuthRedirectUrl(origin) {
  return `${origin}/`;
}

function buildOAuthOptions(redirectTo) {
  return {
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent',
      },
    },
  };
}

assert.equal(displayNameFromUser({ email: 'alice@gmail.com', user_metadata: {} }), 'alice');
assert.equal(
  displayNameFromUser({ id: 'abcd1234', user_metadata: { full_name: 'Alice Gamer' } }),
  'Alice Gamer',
);
assert.equal(getAuthRedirectUrl('https://casino.example'), 'https://casino.example/');

const oauth = buildOAuthOptions('https://casino.example/');
assert.equal(oauth.provider, 'google');
assert.equal(oauth.options.redirectTo, 'https://casino.example/');
assert.equal(oauth.options.queryParams.access_type, 'offline');

console.log('auth.smoke.test.js: ok');
