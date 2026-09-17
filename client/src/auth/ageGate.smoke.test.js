/**
 * Smoke checks for 18+ authorization helpers (no browser UI).
 * Run: node client/src/auth/ageGate.smoke.test.js
 */
import assert from 'node:assert/strict';
import {
  canAccessTables,
  canEnableSignIn,
  confirmAdult,
  confirmMinor,
  enableGuestPlay,
  isGuestPlay,
  isRegistered,
  readAgeGate,
  saveAgreements,
} from './ageGate.js';

const store = {
  data: new Map(),
  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  },
  setItem(key, value) {
    this.data.set(key, String(value));
  },
  removeItem(key) {
    this.data.delete(key);
  },
};

assert.equal(readAgeGate(store).status, 'unknown');
assert.equal(canEnableSignIn(), true);

assert.equal(
  isRegistered({
    isSignedIn: false,
    authConfigured: true,
    guestPlay: true,
  }),
  false,
);
assert.equal(
  isRegistered({
    isSignedIn: true,
    authConfigured: true,
    guestPlay: false,
  }),
  true,
);
assert.equal(
  isRegistered({
    isSignedIn: false,
    authConfigured: false,
    guestPlay: true,
  }),
  true,
);

assert.equal(
  canAccessTables({
    ageStatus: 'unknown',
    isSignedIn: true,
    authConfigured: true,
    guestPlay: false,
  }),
  false,
  'signed-in players still need 18+ before tables',
);

assert.equal(confirmAdult(store).status, 'adult');
assert.equal(readAgeGate(store).status, 'adult');
assert.equal(readAgeGate(store).acceptedTerms, true);

assert.equal(confirmMinor(store).status, 'minor');
assert.equal(
  canAccessTables({
    ageStatus: 'minor',
    isSignedIn: true,
    authConfigured: true,
    guestPlay: true,
  }),
  false,
);

assert.equal(
  canAccessTables({
    ageStatus: 'adult',
    isSignedIn: false,
    authConfigured: true,
    guestPlay: true,
  }),
  false,
);
assert.equal(
  canAccessTables({
    ageStatus: 'adult',
    isSignedIn: true,
    authConfigured: true,
    guestPlay: false,
  }),
  true,
);
assert.equal(
  canAccessTables({
    ageStatus: 'adult',
    isSignedIn: false,
    authConfigured: false,
    guestPlay: false,
  }),
  false,
);

enableGuestPlay(store);
assert.equal(isGuestPlay(store), true);
assert.equal(
  canAccessTables({
    ageStatus: 'adult',
    isSignedIn: false,
    authConfigured: false,
    guestPlay: true,
  }),
  true,
);
assert.equal(
  canAccessTables({
    ageStatus: 'unknown',
    isSignedIn: false,
    authConfigured: false,
    guestPlay: true,
  }),
  false,
  'guest still confirms 18+ after continue',
);

saveAgreements({ acceptedTerms: true, acceptedPrivacy: true, acceptedConduct: true }, store);
const saved = readAgeGate(store);
assert.equal(saved.acceptedTerms, true);
assert.equal(saved.acceptedPrivacy, true);
assert.equal(saved.acceptedConduct, true);

console.log('ageGate.smoke.test.js: ok');
