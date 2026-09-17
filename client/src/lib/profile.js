/**
 * Profile helpers — upsert casino profile linked to auth.users.
 */
import { supabase, isSupabaseConfigured } from './supabase';

export const STARTING_BALANCE = 1000;

function displayNameFromUser(user) {
  const meta = user?.user_metadata || {};
  return (
    meta.full_name ||
    meta.name ||
    meta.user_name ||
    (user?.email ? user.email.split('@')[0] : null) ||
    `Player-${(user?.id || '').slice(0, 4)}`
  );
}

/**
 * Ensure a profiles row exists for the signed-in user.
 * Creates balance / username on first login; returns the profile.
 */
export async function ensureProfile(user) {
  if (!isSupabaseConfigured || !supabase || !user?.id) return null;

  const username = displayNameFromUser(user);
  const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture || null;

  const { data: existing, error: readErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (readErr && readErr.code !== 'PGRST116') {
    console.warn('Profile read failed:', readErr.message);
  }

  if (existing) {
    // Keep username fresh from Google if empty locally
    if (!existing.username && username) {
      const { data } = await supabase
        .from('profiles')
        .update({ username, avatar_url: avatarUrl, updated_at: new Date().toISOString() })
        .eq('id', user.id)
        .select('*')
        .maybeSingle();
      return data || existing;
    }
    return existing;
  }

  const insert = {
    id: user.id,
    username: username.slice(0, 24),
    avatar_url: avatarUrl,
    balance: STARTING_BALANCE,
    games_played: 0,
    history: [],
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase.from('profiles').insert(insert).select('*').maybeSingle();
  if (error) {
    // Race: another tab created it
    const { data: again } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (again) return again;
    console.warn('Profile create failed:', error.message);
    return insert;
  }
  return data;
}

export async function updateProfileHistory(userId, entries) {
  if (!isSupabaseConfigured || !supabase || !userId) return;
  const trimmed = Array.isArray(entries) ? entries.slice(0, 40) : [];
  await supabase
    .from('profiles')
    .update({
      history: trimmed,
      games_played: trimmed.length,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);
}

export async function syncProfileBalance(userId, balance) {
  if (!isSupabaseConfigured || !supabase || !userId) return;
  if (!Number.isFinite(Number(balance))) return;
  await supabase
    .from('profiles')
    .update({ balance: Number(balance), updated_at: new Date().toISOString() })
    .eq('id', userId);
}

/**
 * Persist which room the authenticated user is in so sessions survive
 * refreshes across Shan Koe Mee, Poker, and Ludo.
 */
export async function upsertRoomSession({ userId, roomId, gameType, playerName }) {
  if (!isSupabaseConfigured || !supabase || !userId) return;
  await supabase.from('room_sessions').upsert(
    {
      user_id: userId,
      room_id: roomId || null,
      game_type: gameType || null,
      player_name: playerName || null,
      updated_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
}

export async function clearRoomSession(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return;
  await supabase
    .from('room_sessions')
    .upsert(
      {
        user_id: userId,
        room_id: null,
        game_type: null,
        player_name: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
}

export async function fetchRoomSession(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return null;
  const { data } = await supabase
    .from('room_sessions')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  return data || null;
}

export { displayNameFromUser };
