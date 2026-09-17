/**
 * Supabase Realtime helpers for casino room membership.
 * Complements Socket.IO: persists which table you're on and broadcasts presence
 * so reconnects can rejoin SKM / Poker / Ludo without "not in a room".
 */
import { supabase, isSupabaseConfigured } from './supabase';
import { upsertRoomSession, fetchRoomSession } from './profile';

/**
 * Subscribe to postgres changes on the current user's room_sessions row.
 * @param {string} userId
 * @param {(row: object | null) => void} onChange
 * @returns {() => void} unsubscribe
 */
export function subscribeRoomSession(userId, onChange) {
  if (!isSupabaseConfigured || !supabase || !userId) return () => {};

  const channel = supabase
    .channel(`room_session:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_sessions',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new || payload.old || null;
        onChange(row);
      },
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Join a presence channel for a live game room (all authenticated seats).
 * @returns {{ leave: () => void, track: (meta: object) => Promise<void> }}
 */
export function joinRoomPresence({ roomId, userId, playerName, gameType }) {
  if (!isSupabaseConfigured || !supabase || !roomId) {
    return { leave: () => {}, track: async () => {} };
  }

  const channel = supabase.channel(`game_room:${roomId}`, {
    config: { presence: { key: userId || `anon-${Date.now()}` } },
  });

  channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await channel.track({
        userId: userId || null,
        playerName: playerName || '',
        gameType: gameType || '',
        at: Date.now(),
      });
    }
  });

  return {
    leave: () => {
      supabase.removeChannel(channel);
    },
    track: async (meta) => {
      await channel.track({
        userId: userId || null,
        playerName: playerName || '',
        gameType: gameType || '',
        at: Date.now(),
        ...meta,
      });
    },
  };
}

/**
 * Heartbeat: refresh room_sessions so other devices / tabs stay aligned.
 */
export async function heartbeatRoomSession({ userId, roomId, gameType, playerName }) {
  if (!userId || !roomId) return;
  await upsertRoomSession({ userId, roomId, gameType, playerName });
}

/**
 * Resolve the best room id to rejoin from local + remote session.
 */
export async function resolveRejoinTarget(localSession, userId) {
  if (localSession?.roomId) {
    return {
      roomId: localSession.roomId,
      playerName: localSession.playerName || '',
      gameType: localSession.gameType || '',
      source: 'local',
    };
  }
  if (!userId) return null;
  const remote = await fetchRoomSession(userId);
  if (!remote?.room_id) return null;
  return {
    roomId: remote.room_id,
    playerName: remote.player_name || '',
    gameType: remote.game_type || '',
    source: 'remote',
  };
}
