/**
 * Browser helper for custodial TRON deposit addresses.
 * Talks to the game server. The client never sees the HD seed or private keys.
 */
import { SOCKET_URL } from '../socket';

export function walletApiBase() {
  const fromEnv = String(import.meta.env.VITE_SOCKET_URL || '').trim();
  const base = (fromEnv || SOCKET_URL || '').replace(/\/$/, '');
  return base;
}

export function walletUrl(path) {
  const root = walletApiBase();
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${root}${suffix}`;
}

export async function fetchWalletHealth() {
  const res = await fetch(walletUrl('/api/wallet/health'));
  if (!res.ok) {
    return { ok: false, error: 'wallet_unavailable' };
  }
  return res.json();
}

export async function fetchMyWallet(accessToken) {
  const token = String(accessToken || '').trim();
  if (!token) {
    return { error: 'unauthorized', message: 'Sign in required.' };
  }
  const res = await fetch(walletUrl('/api/wallet/me'), {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      error: body.error || 'wallet_error',
      message: body.message || 'Wallet request failed.',
      status: res.status,
    };
  }
  return body;
}

export async function ensureMyWallet(accessToken) {
  const token = String(accessToken || '').trim();
  if (!token) {
    return { error: 'unauthorized', message: 'Sign in required.' };
  }
  const res = await fetch(walletUrl('/api/wallet/ensure'), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      error: body.error || 'wallet_error',
      message: body.message || 'Wallet request failed.',
      status: res.status,
    };
  }
  return body;
}
