/**
 * HD wallet + TRON address tests. No live network.
 * Run: node wallet/hdWallet.test.mjs
 */
import assert from 'node:assert/strict';
import {
  addressFromPrivateKey,
  base58ToHexAddress,
  derivationPath,
  deriveTronAccount,
  deriveTronAddresses,
  generateMnemonicPhrase,
  hexAddressToBase58,
  indexFromUserId,
  isValidMnemonic,
  isValidTronAddress,
  publicAccount,
} from './hdWallet.mjs';
import { parseTronBalances, tronHeaders, tronPublicConfig } from './tronClient.mjs';
import {
  assertNoSecrets,
  publicHealth,
  WalletError,
} from './service.mjs';

const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const RIPPLE =
  'ripple scissors kick mammal hire column oak again sun offer wealth tomorrow wagon turn fatal';

assert.equal(derivationPath(0), "m/44'/195'/0'/0/0");
assert.equal(derivationPath(7), "m/44'/195'/0'/0/7");
assert.equal(isValidMnemonic(ABANDON), true);
assert.equal(isValidMnemonic('not a mnemonic'), false);

// TronWeb documented Base58Check round-trip
assert.equal(
  hexAddressToBase58('418840E6C55B9ADA326D211D818C34A994AECED808'),
  'TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL',
);
assert.equal(
  base58ToHexAddress('TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL'),
  '418840e6c55b9ada326d211d818c34a994aeced808',
);
assert.equal(isValidTronAddress('TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL'), true);
assert.equal(isValidTronAddress('not-an-address'), false);
assert.equal(isValidTronAddress('0x9858effd232b4033e47d90003d41ec34ecaeda94'), false);

// secp256k1 generator → known ETH last-20, then TRON prefix 0x41
const fromOne = addressFromPrivateKey(
  '0000000000000000000000000000000000000000000000000000000000000001',
);
assert.equal(fromOne.hexAddress, '417e5f4552091a69125d5dfcb7b8c2659029395bdf');
assert.equal(fromOne.address, 'TMVQGm1qAQYVdetCeGRRkTWYYrLXuHK2HC');
assert.equal(isValidTronAddress(fromOne.address), true);

const abandon0 = deriveTronAccount(ABANDON, { index: 0 });
assert.equal(abandon0.path, "m/44'/195'/0'/0/0");
assert.equal(abandon0.address, 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH');
assert.equal(abandon0.address.startsWith('T'), true);
assert.equal(abandon0.privateKeyHex, undefined);

const abandon0again = deriveTronAccount(ABANDON, { index: 0 });
assert.equal(abandon0again.address, abandon0.address);

const abandon1 = deriveTronAccount(ABANDON, { index: 1 });
assert.equal(abandon1.address, 'TSeJkUh4Qv67VNFwY8LaAxERygNdy6NQZK');
assert.notEqual(abandon1.address, abandon0.address);

const secret = deriveTronAccount(ABANDON, { index: 0, includePrivateKey: true });
assert.match(secret.privateKeyHex, /^[0-9a-f]{64}$/);
assert.deepEqual(publicAccount(secret), {
  address: abandon0.address,
  hexAddress: abandon0.hexAddress,
  index: 0,
  path: abandon0.path,
});

const many = deriveTronAddresses(ABANDON, 3);
assert.equal(many.length, 3);
assert.equal(many[0].address, abandon0.address);
assert.equal(many[1].address, abandon1.address);
assert.equal(many.every((row) => !row.privateKeyHex), true);

const ripple0 = deriveTronAccount(RIPPLE, { index: 0 });
assert.equal(ripple0.address, 'TJ9VWHMsmZLeA5Xp6WmDLiN4as1eySgB9c');
assert.equal(isValidTronAddress(ripple0.address), true);

const idxA = indexFromUserId('user-a');
const idxB = indexFromUserId('user-b');
assert.equal(indexFromUserId('user-a'), idxA);
assert.notEqual(idxA, idxB);
assert.ok(idxA >= 0 && idxA < 0x80000000);

const phrase = generateMnemonicPhrase(128);
assert.equal(phrase.split(' ').length, 12);
assert.equal(isValidMnemonic(phrase), true);
const generated = deriveTronAccount(phrase, { index: 0 });
assert.equal(isValidTronAddress(generated.address), true);

const parsed = parseTronBalances({
  balance: 2_500_000,
  trc20: [{ TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: '1500000' }],
});
assert.equal(parsed.trxSun, 2_500_000);
assert.equal(parsed.trx, 2.5);
assert.equal(parsed.usdtSun, '1500000');
assert.equal(parsed.usdt, 1.5);

const headers = tronHeaders();
assert.equal(headers.Accept, 'application/json');
assert.equal(headers['TRON-PRO-API-KEY'], undefined);

process.env.TRON_API_KEY = 'test-key';
assert.equal(tronHeaders()['TRON-PRO-API-KEY'], 'test-key');
delete process.env.TRON_API_KEY;

const cfg = tronPublicConfig();
assert.equal(cfg.configured, true);
assert.equal(cfg.network, 'mainnet');
assert.match(cfg.apiUrl, /^https:\/\//);

const health = publicHealth();
assert.equal(health.ok, true);
assert.equal(typeof health.hdReady, 'boolean');
assert.equal('mnemonic' in health, false);
assertNoSecrets(health);

assert.throws(
  () => assertNoSecrets({ mnemonic: 'secret' }),
  (err) => err instanceof WalletError && err.code === 'secret_leak',
);

console.log('wallet/hdWallet.test.mjs: ok');
