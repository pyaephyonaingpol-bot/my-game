/**
 * Client-side 18+ self-authorization. This is an access gate, not government ID KYC.
 * Sign-in (Google / guest) is ungated. Age confirmation happens after an account exists.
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
  return writeAgeGate(
    {
      status: 'adult',
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedConduct: true,
    },
    storage,
  );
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

export function clearGuestPlay(storage = defaultStorage()) {
  try {
    storage.removeItem(GUEST_PLAY_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Google / guest continue is always available. Age is confirmed after registration.
 */
export function canEnableSignIn() {
  return true;
}

/** An account exists: Google session, or guest on a demo server without auth. */
export function isRegistered({ isSignedIn, authConfigured, guestPlay }) {
  if (authConfigured) return Boolean(isSignedIn);
  return Boolean(isSignedIn || guestPlay);
}

/**
 * Tables require a registered account plus 18+ confirmation.
 * Guest continue is only for local/demo when Google is not wired.
 */
export function canAccessTables({
  ageStatus,
  isSignedIn,
  authConfigured,
  guestPlay,
}) {
  if (ageStatus !== 'adult') return false;
  return isRegistered({ isSignedIn, authConfigured, guestPlay });
}
