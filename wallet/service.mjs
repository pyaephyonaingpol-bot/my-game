/**
 * Orchestrates HD derivation + optional Supabase persistence + TronGrid balances.
 * HTTP handlers must only return publicAccount fields — never mnemonic / private keys.
 */
import {
  deriveTronAccount,
  indexFromUserId,
  isValidMnemonic,
  isValidTronAddress,
  normalizeMnemonic,
  publicAccount,
} from './hdWallet.mjs';
import {
  fetchBalances,
  isTronApiConfigured,
  tronNetwork,
  tronPublicConfig,
} from './tronClient.mjs';
import {
  findWalletByUserId,
  getUserFromAccessToken,
  insertWallet,
  isSupabaseAuthConfigured,
  isSupabaseWalletConfigured,
  nextDerivationIndex,
  supabasePublicConfig,
} from './supabaseWallets.mjs';

/** Mutable seams so tests can stub persistence without a live Supabase project. */
export const walletDeps = {
  isSupabaseWalletConfigured,
  findWalletByUserId,
  nextDerivationIndex,
  insertWallet,
  getUserFromAccessToken,
  fetchBalances,
};

export class WalletError extends Error {
  constructor(code, publicMessage, status = 500) {
    super(publicMessage);
    this.name = 'WalletError';
    this.code = code;
    this.publicMessage = publicMessage;
    this.status = status;
  }
}

export function readMnemonicFromEnv() {
  const raw = process.env.TRON_HD_MNEMONIC;
  if (typeof raw !== 'string' || !raw.trim()) return '';
  return normalizeMnemonic(raw);
}

export function hdPassphrase() {
  return typeof process.env.TRON_HD_PASSPHRASE === 'string' ? process.env.TRON_HD_PASSPHRASE : '';
}

export function isHdReady() {
  const mnemonic = readMnemonicFromEnv();
  return Boolean(mnemonic) && isValidMnemonic(mnemonic);
}

export function publicHealth() {
  return {
    ok: true,
    hdReady: isHdReady(),
    supabase: supabasePublicConfig(),
    tron: tronPublicConfig(),
  };
}

export async function authenticateUser(accessToken) {
  if (!isSupabaseAuthConfigured()) {
    throw new WalletError(
      'auth_not_configured',
      'Supabase auth is not configured on the server.',
      503,
    );
  }
  const user = await getUserFromAccessToken(accessToken);
  if (!user?.id) {
    throw new WalletError('unauthorized', 'Sign in required.', 401);
  }
  return user;
}

function requireMnemonic() {
  const mnemonic = readMnemonicFromEnv();
  if (!mnemonic || !isValidMnemonic(mnemonic)) {
    throw new WalletError(
      'hd_not_configured',
      'TRON_HD_MNEMONIC is missing or invalid on the server.',
      503,
    );
  }
  return mnemonic;
}

function toPublicWallet(row, persisted) {
  return {
    address: row.address,
    hexAddress: row.hex_address || row.hexAddress,
    index: row.derivation_index ?? row.index,
    path: row.derivation_path || row.path,
    network: row.network || tronNetwork(),
    persisted: Boolean(persisted),
  };
}

async function allocateIndex(userId) {
  if (walletDeps.isSupabaseWalletConfigured()) {
    const next = await walletDeps.nextDerivationIndex();
    if (Number.isInteger(next)) return next;
  }
  return indexFromUserId(userId);
}

export async function ensureDepositWallet(userId) {
  const id = String(userId || '').trim();
  if (!id) {
    throw new WalletError('user_required', 'userId is required.', 400);
  }

  if (walletDeps.isSupabaseWalletConfigured()) {
    const existing = await walletDeps.findWalletByUserId(id);
    if (existing?.address) return toPublicWallet(existing, true);
  }

  const mnemonic = requireMnemonic();
  const index = await allocateIndex(id);
  const derived = deriveTronAccount(mnemonic, {
    index,
    passphrase: hdPassphrase(),
    includePrivateKey: false,
  });

  const row = {
    user_id: id,
    address: derived.address,
    hex_address: derived.hexAddress,
    derivation_index: derived.index,
    derivation_path: derived.path,
    network: tronNetwork(),
  };

  if (walletDeps.isSupabaseWalletConfigured()) {
    const saved = await walletDeps.insertWallet(row);
    if (saved) return toPublicWallet(saved, true);
  }

  return toPublicWallet(row, false);
}

export async function getWalletWithBalances(userId) {
  const wallet = await ensureDepositWallet(userId);
  let chain = {
    configured: isTronApiConfigured(),
    found: false,
    trxSun: null,
    trx: null,
    usdtSun: null,
    usdt: null,
  };

  if (wallet.address && isTronApiConfigured()) {
    try {
      chain = await walletDeps.fetchBalances(wallet.address);
    } catch (err) {
      chain = {
        ...chain,
        error: err?.code || 'tron_unavailable',
      };
    }
  }

  return {
    ...wallet,
    chain,
  };
}

export function assertNoSecrets(payload) {
  const json = JSON.stringify(payload);
  if (/mnemonic|privateKey|xprv|TRON_HD/i.test(json)) {
    throw new WalletError('secret_leak', 'Refusing to return wallet secrets.', 500);
  }
  return payload;
}

export { isValidTronAddress, publicAccount };
