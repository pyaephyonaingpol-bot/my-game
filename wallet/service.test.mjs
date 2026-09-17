/**
 * Wallet service tests with injected Supabase stubs. No live network.
 * Run: node wallet/service.test.mjs
 */
import assert from 'node:assert/strict';
import { deriveTronAccount } from './hdWallet.mjs';
import { ensureDepositWallet, WalletError, walletDeps } from './service.mjs';

const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

const expected0 = deriveTronAccount(ABANDON, { index: 0 });

delete process.env.TRON_HD_MNEMONIC;
await assert.rejects(
  () => ensureDepositWallet('11111111-1111-1111-1111-111111111111'),
  (err) => err instanceof WalletError && err.code === 'hd_not_configured' && err.status === 503,
);

process.env.TRON_HD_MNEMONIC = ABANDON;
process.env.TRON_NETWORK = 'mainnet';
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const hashed = await ensureDepositWallet('user-demo');
assert.equal(hashed.address.startsWith('T'), true);
assert.equal(hashed.persisted, false);
assert.equal(hashed.path.startsWith("m/44'/195'/"), true);
assert.equal(hashed.privateKeyHex, undefined);
assert.equal(hashed.mnemonic, undefined);

const hashedAgain = await ensureDepositWallet('user-demo');
assert.equal(hashedAgain.address, hashed.address);

const store = new Map();
const original = { ...walletDeps };

walletDeps.isSupabaseWalletConfigured = () => true;
walletDeps.findWalletByUserId = async (userId) => store.get(userId) || null;
walletDeps.nextDerivationIndex = async () => store.size;
walletDeps.insertWallet = async (row) => {
  const saved = {
    user_id: row.user_id,
    address: row.address,
    hex_address: row.hex_address,
    derivation_index: row.derivation_index,
    derivation_path: row.derivation_path,
    network: row.network,
  };
  store.set(row.user_id, saved);
  return saved;
};

try {
  const first = await ensureDepositWallet('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  assert.equal(first.index, 0);
  assert.equal(first.address, expected0.address);
  assert.equal(first.persisted, true);

  const again = await ensureDepositWallet('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  assert.equal(again.address, first.address);
  assert.equal(store.size, 1);

  const second = await ensureDepositWallet('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
  assert.equal(second.index, 1);
  assert.notEqual(second.address, first.address);
} finally {
  Object.assign(walletDeps, original);
}

console.log('wallet/service.test.mjs: ok');
