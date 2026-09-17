/**
 * Smoke checks for the browser TRON wallet helper (no live network).
 * Run: node client/src/lib/tronWallet.smoke.test.js
 */
import assert from 'node:assert/strict';

function walletApiBase(envUrl, fallback) {
  const fromEnv = String(envUrl || '').trim();
  return (fromEnv || fallback || '').replace(/\/$/, '');
}

function walletUrl(base, path) {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

function publicWalletPayload(row) {
  return {
    address: row.address,
    hexAddress: row.hexAddress,
    path: row.path,
    network: row.network,
    chain: row.chain,
  };
}

assert.equal(
  walletApiBase('https://game.example/', 'https://ignored.example'),
  'https://game.example',
);
assert.equal(walletApiBase('', 'https://my-game.example'), 'https://my-game.example');
assert.equal(
  walletUrl('https://game.example', '/api/wallet/me'),
  'https://game.example/api/wallet/me',
);

const payload = publicWalletPayload({
  address: 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH',
  hexAddress: '41deadbeef',
  path: "m/44'/195'/0'/0/0",
  network: 'mainnet',
  chain: { trx: 0, usdt: 0 },
  mnemonic: 'should-not-copy',
  privateKeyHex: 'should-not-copy',
});
assert.equal(payload.address.startsWith('T'), true);
assert.equal('mnemonic' in payload, false);
assert.equal('privateKeyHex' in payload, false);

console.log('tronWallet.smoke.test.js: ok');
