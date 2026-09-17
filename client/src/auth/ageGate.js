/**
 * Client-side 18+ self-authorization. This is an access gate, not government ID KYC.
 */

export const AGE_GATE_KEY = 'skmAgeGate';
export const GUEST_PLAY_KEY = 'skmGuestPlay';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

export function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return memoryStorage();
}

export function readAgeGate(storage = defaultStorage()) {
  try {
    const raw = storage.getItem(AGE_GATE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data?.status === 'adult' || data?.status === 'minor') {
      return {
        status: data.status,
        at: Number(data.at) || 0,
        acceptedTerms: Boolean(data.acceptedTerms),
        acceptedPrivacy: Boolean(data.acceptedPrivacy),
        acceptedConduct: Boolean(data.acceptedConduct),
      };
    }
  } catch {
    /* ignore */
  }
  return {
    status: 'unknown',
    at: 0,
    acceptedTerms: false,
    acceptedPrivacy: false,
    acceptedConduct: false,
  };
}

export function writeAgeGate(patch, storage = defaultStorage()) {
  const current = readAgeGate(storage);
  const next = { ...current, ...patch, at: Date.now() };
  storage.setItem(AGE_GATE_KEY, JSON.stringify(next));
  return next;
}

export function confirmAdult(storage = defaultStorage()) {
  return writeAgeGate({ status: 'adult' }, storage);
}

export function confirmMinor(storage = defaultStorage()) {
  return writeAgeGate({ status: 'minor' }, storage);
}

export function saveAgreements(flags, storage = defaultStorage()) {
  return writeAgeGate(flags, storage);
}

export function isGuestPlay(storage = defaultStorage()) {
  try {
    return storage.getItem(GUEST_PLAY_KEY) === '1';
  } catch {
    return false;
  }
}

export function enableGuestPlay(storage = defaultStorage()) {
  storage.setItem(GUEST_PLAY_KEY, '1');
}

export function canEnableSignIn({
  ageStatus,
  acceptedTerms,
  acceptedPrivacy,
  acceptedConduct,
}) {
  return (
    ageStatus === 'adult' &&
    Boolean(acceptedTerms) &&
    Boolean(acceptedPrivacy) &&
    Boolean(acceptedConduct)
  );
}

/**
 * Tables require 18+ plus Google when Supabase auth is configured.
 * Guest continue is only for local/demo when Google is not wired.
 */
export function canAccessTables({
  ageStatus,
  isSignedIn,
  authConfigured,
  guestPlay,
}) {
  if (ageStatus !== 'adult') return false;
  if (authConfigured) return Boolean(isSignedIn);
  return Boolean(isSignedIn || guestPlay);
}
