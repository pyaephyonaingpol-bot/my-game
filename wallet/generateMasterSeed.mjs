#!/usr/bin/env node
/**
 * One-time operator helper: print a BIP39 mnemonic for TRON_HD_MNEMONIC.
 *
 *   node wallet/generateMasterSeed.mjs          # 12 words
 *   node wallet/generateMasterSeed.mjs 256      # 24 words
 *   node wallet/generateMasterSeed.mjs --from-env
 *
 * Never commit the printed phrase. Never expose it to the client or Supabase.
 */
import {
  deriveTronAccount,
  generateMnemonicPhrase,
  isValidMnemonic,
  normalizeMnemonic,
} from './hdWallet.mjs';

const args = process.argv.slice(2);
const fromEnv = args.includes('--from-env');
const strengthArg = args.find((a) => /^\d+$/.test(a));
const strength = strengthArg ? Number(strengthArg) : 128;

function printAccount(mnemonic, index = 0) {
  const account = deriveTronAccount(mnemonic, { index, includePrivateKey: false });
  console.log(`Index ${index} path ${account.path}`);
  console.log(`Address ${account.address}`);
  console.log(`Hex     ${account.hexAddress}`);
}

if (fromEnv) {
  const mnemonic = normalizeMnemonic(process.env.TRON_HD_MNEMONIC || '');
  if (!mnemonic || !isValidMnemonic(mnemonic)) {
    console.error('TRON_HD_MNEMONIC is missing or invalid.');
    process.exit(1);
  }
  console.log('Using TRON_HD_MNEMONIC from the environment (phrase not printed).');
  printAccount(mnemonic, 0);
  printAccount(mnemonic, 1);
  process.exit(0);
}

if (![128, 160, 192, 224, 256].includes(strength)) {
  console.error('Strength must be 128, 160, 192, 224, or 256.');
  process.exit(1);
}

const mnemonic = generateMnemonicPhrase(strength);
console.log('Store this phrase as TRON_HD_MNEMONIC on the server only.');
console.log('Do not put it in VITE_* env, git, the browser, or Supabase.\n');
console.log(mnemonic);
console.log('');
printAccount(mnemonic, 0);
