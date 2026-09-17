/**
 * Persist public TRON deposit addresses only.
 * Seeds / private keys must never be written to Supabase.
 *
 * Env:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY  (server insert / next-index)
 *   SUPABASE_ANON_KEY          (enough to verify user JWTs)
 */
import { createClient } from '@supabase/supabase-js';

export const TRON_WALLETS_TABLE = 'tron_wallets';

let serviceClient = null;
let authClient = null;

export function supabaseUrl() {
  return String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
}

export function serviceRoleKey() {
  return String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export function anonKey() {
  return String(
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
  ).trim();
}

export function isSupabaseWalletConfigured() {
  return Boolean(supabaseUrl() && serviceRoleKey());
}

export function isSupabaseAuthConfigured() {
  return Boolean(supabaseUrl() && (anonKey() || serviceRoleKey()));
}

export function supabasePublicConfig() {
  return {
    configured: isSupabaseWalletConfigured(),
    authConfigured: isSupabaseAuthConfigured(),
    url: supabaseUrl() || null,
    table: TRON_WALLETS_TABLE,
  };
}

function clientOptions() {
  return {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  };
}

export function getServiceClient() {
  if (!isSupabaseWalletConfigured()) return null;
  if (!serviceClient) {
    serviceClient = createClient(supabaseUrl(), serviceRoleKey(), clientOptions());
  }
  return serviceClient;
}

export function getAuthClient() {
  if (!isSupabaseAuthConfigured()) return null;
  if (!authClient) {
    const key = anonKey() || serviceRoleKey();
    authClient = createClient(supabaseUrl(), key, clientOptions());
  }
  return authClient;
}

export async function getUserFromAccessToken(accessToken) {
  const token = String(accessToken || '').trim();
  if (!token) return null;
  const client = getAuthClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user?.id) return null;
  return { id: data.user.id, email: data.user.email || null };
}

export async function findWalletByUserId(userId, client = getServiceClient()) {
  if (!client || !userId) return null;
  const { data, error } = await client
    .from(TRON_WALLETS_TABLE)
    .select('user_id, address, hex_address, derivation_index, derivation_path, network, created_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error && error.code !== 'PGRST116') {
    const err = new Error('Failed to read tron_wallets.');
    err.code = 'supabase_read_failed';
    err.cause = error;
    throw err;
  }
  return data || null;
}

export async function nextDerivationIndex(client = getServiceClient()) {
  if (!client) return null;
  const { data, error } = await client
    .from(TRON_WALLETS_TABLE)
    .select('derivation_index')
    .order('derivation_index', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error && error.code !== 'PGRST116') {
    const err = new Error('Failed to allocate derivation index.');
    err.code = 'supabase_index_failed';
    err.cause = error;
    throw err;
  }
  const max = Number(data?.derivation_index);
  return Number.isInteger(max) ? max + 1 : 0;
}

export async function insertWallet(row, client = getServiceClient()) {
  if (!client) return null;
  const payload = {
    user_id: row.user_id,
    address: row.address,
    hex_address: row.hex_address,
    derivation_index: row.derivation_index,
    derivation_path: row.derivation_path,
    network: row.network,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await client
    .from(TRON_WALLETS_TABLE)
    .insert(payload)
    .select('user_id, address, hex_address, derivation_index, derivation_path, network, created_at')
    .maybeSingle();

  if (!error) return data;

  // Unique user_id: another request created it first.
  if (error.code === '23505') {
    const existing = await findWalletByUserId(row.user_id, client);
    if (existing) return existing;
  }

  const err = new Error('Failed to insert tron_wallets row.');
  err.code = 'supabase_insert_failed';
  err.cause = error;
  throw err;
}

/** Test seam — drop cached clients between cases. */
export function resetSupabaseClients() {
  serviceClient = null;
  authClient = null;
}
