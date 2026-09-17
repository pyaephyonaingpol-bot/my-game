/**
 * Custodial BIP39 / BIP44 HD wallet for TRON deposit addresses.
 *
 * Path: m/44'/195'/0'/0/{index}  (SLIP-44 coin type 195)
 * Address: uncompressed secp256k1 pubkey → keccak256 → last 20 bytes → 0x41 → Base58Check
 *
 * Private keys and mnemonics stay in this module. Callers must not log or persist them.
 */
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { HDKey } from '@scure/bip32';
import { getPublicKey } from '@noble/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { base58check } from '@scure/base';

export const TRON_COIN_TYPE = 195;
export const TRON_ADDRESS_PREFIX = 0x41;
export const BIP44_PURPOSE = 44;
export const DEFAULT_ACCOUNT = 0;
export const DEFAULT_CHANGE = 0;

const b58check = base58check(sha256);

const utf8 = new TextEncoder();

/** @type {{ mnemonic: string, passphrase: string, root: HDKey } | null} */
let masterCache = null;

export function derivationPath(index, { account = DEFAULT_ACCOUNT, change = DEFAULT_CHANGE } = {}) {
  const i = assertIndex(index);
  return `m/${BIP44_PURPOSE}'/${TRON_COIN_TYPE}'/${assertIndex(account)}'/${assertIndex(change)}/${i}`;
}

export function generateMnemonicPhrase(strength = 128) {
  if (![128, 160, 192, 224, 256].includes(strength)) {
    throw new Error('Mnemonic strength must be 128, 160, 192, 224, or 256 bits.');
  }
  return generateMnemonic(wordlist, strength);
}

export function isValidMnemonic(mnemonic) {
  if (typeof mnemonic !== 'string' || !mnemonic.trim()) return false;
  return validateMnemonic(normalizeMnemonic(mnemonic), wordlist);
}

export function normalizeMnemonic(mnemonic) {
  return String(mnemonic || '')
    .trim()
    .split(/\s+/)
    .join(' ');
}

export function masterFromMnemonic(mnemonic, passphrase = '') {
  const phrase = normalizeMnemonic(mnemonic);
  if (!validateMnemonic(phrase, wordlist)) {
    const err = new Error('Invalid BIP39 mnemonic.');
    err.code = 'invalid_mnemonic';
    throw err;
  }
  const pass = typeof passphrase === 'string' ? passphrase : '';
  if (
    masterCache &&
    masterCache.mnemonic === phrase &&
    masterCache.passphrase === pass
  ) {
    return masterCache.root;
  }
  const seed = mnemonicToSeedSync(phrase, pass);
  const root = HDKey.fromMasterSeed(seed);
  masterCache = { mnemonic: phrase, passphrase: pass, root };
  return root;
}

/**
 * Derive one TRON account. Private key is omitted unless includePrivateKey is true
 * (tests / one-time operator scripts only).
 */
export function deriveTronAccount(
  mnemonic,
  { index = 0, passphrase = '', includePrivateKey = false, account, change } = {},
) {
  const path = derivationPath(index, { account, change });
  const root = masterFromMnemonic(mnemonic, passphrase);
  const child = root.derive(path);
  if (!child.privateKey) {
    throw new Error('HD node has no private key.');
  }
  const { address, hexAddress } = addressFromPrivateKey(child.privateKey);
  const result = {
    index: assertIndex(index),
    path,
    address,
    hexAddress,
  };
  if (includePrivateKey) {
    result.privateKeyHex = bytesToHex(child.privateKey);
  }
  return result;
}

export function deriveTronAddresses(mnemonic, count, options = {}) {
  const n = Number(count);
  if (!Number.isInteger(n) || n < 1 || n > 1000) {
    throw new Error('count must be an integer between 1 and 1000.');
  }
  const start = assertIndex(options.start ?? 0);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push(deriveTronAccount(mnemonic, { ...options, index: start + i, includePrivateKey: false }));
  }
  return out;
}

export function addressFromPrivateKey(privateKey) {
  const priv = toBytes(privateKey, 32);
  const pubUncompressed = getPublicKey(priv, false);
  return addressFromUncompressedPublicKey(pubUncompressed);
}

export function addressFromUncompressedPublicKey(publicKey) {
  const pub = toBytes(publicKey);
  if (pub.length !== 65 || pub[0] !== 0x04) {
    throw new Error('Expected a 65-byte uncompressed secp256k1 public key.');
  }
  const hash = keccak_256(pub.subarray(1));
  const body = hash.subarray(hash.length - 20);
  const payload = new Uint8Array(21);
  payload[0] = TRON_ADDRESS_PREFIX;
  payload.set(body, 1);
  return {
    hexAddress: bytesToHex(payload),
    address: encodeTronAddress(payload),
  };
}

export function encodeTronAddress(payload21) {
  const payload = toBytes(payload21, 21);
  if (payload[0] !== TRON_ADDRESS_PREFIX) {
    throw new Error('TRON address payload must start with 0x41.');
  }
  return b58check.encode(payload);
}

export function decodeTronAddress(address) {
  if (typeof address !== 'string' || !address.trim()) {
    throw new Error('Address is required.');
  }
  const payload = b58check.decode(address.trim());
  if (payload.length !== 21 || payload[0] !== TRON_ADDRESS_PREFIX) {
    throw new Error('Not a mainnet TRON address.');
  }
  return payload;
}

export function isValidTronAddress(address) {
  try {
    decodeTronAddress(address);
    return true;
  } catch {
    return false;
  }
}

export function hexAddressToBase58(hexAddress) {
  const hex = String(hexAddress || '')
    .replace(/^0x/i, '')
    .toLowerCase();
  const padded = hex.length === 40 ? `41${hex}` : hex;
  if (!/^[0-9a-f]{42}$/.test(padded) || !padded.startsWith('41')) {
    throw new Error('Hex address must be 21 bytes starting with 41.');
  }
  return encodeTronAddress(hexToBytes(padded));
}

export function base58ToHexAddress(address) {
  return bytesToHex(decodeTronAddress(address));
}

/** Stable non-hardened index when no database is available to allocate sequentially. */
export function indexFromUserId(userId) {
  const id = String(userId || '').trim();
  if (!id) throw new Error('userId is required.');
  const digest = sha256(utf8.encode(`tron:${id}`));
  const n =
    ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  return n % 0x80000000;
}

export function publicAccount(account) {
  if (!account) return null;
  return {
    address: account.address,
    hexAddress: account.hexAddress,
    index: account.index,
    path: account.path,
  };
}

export function assertIndex(index) {
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= 0x80000000) {
    throw new Error('Derivation index must be an integer in 0..2^31-1.');
  }
  return i;
}

export function bytesToHex(bytes) {
  return Array.from(toBytes(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex) {
  const clean = String(hex || '').replace(/^0x/i, '');
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(clean)) {
    throw new Error('Invalid hex string.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBytes(value, expectedLength) {
  let bytes;
  if (value instanceof Uint8Array) bytes = value;
  else if (typeof value === 'string') bytes = hexToBytes(value);
  else throw new Error('Expected bytes or hex string.');
  if (expectedLength != null && bytes.length !== expectedLength) {
    throw new Error(`Expected ${expectedLength} bytes, got ${bytes.length}.`);
  }
  return bytes;
}
