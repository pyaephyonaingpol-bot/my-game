/**
 * TronGrid REST adapter. Ready for mainnet / Nile / Shasta.
 * Set TRON_API_URL + optional TRON_API_KEY. Never sends HD material.
 */
import { isValidTronAddress } from './hdWallet.mjs';

export const DEFAULT_TRON_API_URL = 'https://api.trongrid.io';
export const USDT_TRC20_MAINNET = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
export const SUN_PER_TRX = 1_000_000;

const NETWORK_URLS = {
  mainnet: 'https://api.trongrid.io',
  nile: 'https://nile.trongrid.io',
  shasta: 'https://api.shasta.trongrid.io',
};

export function tronNetwork() {
  const raw = String(process.env.TRON_NETWORK || 'mainnet').trim().toLowerCase();
  return NETWORK_URLS[raw] ? raw : 'mainnet';
}

export function tronApiUrl() {
  const override = String(process.env.TRON_API_URL || '').trim().replace(/\/$/, '');
  if (override) return override;
  return NETWORK_URLS[tronNetwork()] || DEFAULT_TRON_API_URL;
}

export function tronApiKey() {
  return String(process.env.TRON_API_KEY || '').trim();
}

export function usdtContract() {
  const override = String(process.env.TRON_USDT_CONTRACT || '').trim();
  if (override) return override;
  return USDT_TRC20_MAINNET;
}

export function isTronApiConfigured() {
  return Boolean(tronApiUrl());
}

export function tronPublicConfig() {
  return {
    configured: isTronApiConfigured(),
    network: tronNetwork(),
    apiUrl: tronApiUrl(),
    hasApiKey: Boolean(tronApiKey()),
    usdtContract: usdtContract(),
  };
}

export function tronHeaders(extra = {}) {
  const headers = { Accept: 'application/json', ...extra };
  const key = tronApiKey();
  if (key) headers['TRON-PRO-API-KEY'] = key;
  return headers;
}

export async function tronFetch(pathOrUrl, { method = 'GET', body, timeoutMs = 12_000 } = {}) {
  const base = tronApiUrl();
  const url = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `${base}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: tronHeaders(body != null ? { 'Content-Type': 'application/json' } : {}),
      body: body != null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const err = new Error(`Tron API ${res.status}`);
      err.code = 'tron_http_error';
      err.status = res.status;
      err.body = json;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function getNowBlock() {
  return tronFetch('/wallet/getnowblock', { method: 'POST', body: {} });
}

export async function getAccount(address) {
  if (!isValidTronAddress(address)) {
    const err = new Error('Invalid TRON address.');
    err.code = 'invalid_address';
    throw err;
  }
  const json = await tronFetch(`/v1/accounts/${encodeURIComponent(address)}`);
  return json?.data?.[0] || null;
}

export function parseTronBalances(account, contract = usdtContract()) {
  const trxSun = Number(account?.balance || 0);
  const rows = Array.isArray(account?.trc20) ? account.trc20 : [];
  let usdtSun = 0n;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const raw = row[contract];
    if (raw == null) continue;
    try {
      usdtSun = BigInt(String(raw));
    } catch {
      usdtSun = 0n;
    }
  }
  return {
    trxSun,
    trx: trxSun / SUN_PER_TRX,
    usdtSun: usdtSun.toString(),
    usdt: Number(usdtSun) / SUN_PER_TRX,
    usdtContract: contract,
  };
}

export async function fetchBalances(address) {
  const account = await getAccount(address);
  return {
    configured: true,
    found: Boolean(account),
    ...parseTronBalances(account),
  };
}

export async function pingTron() {
  const block = await getNowBlock();
  const number = block?.block_header?.raw_data?.number ?? null;
  return { ok: true, blockNumber: number };
}
