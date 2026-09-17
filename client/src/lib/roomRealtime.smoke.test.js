/**
 * Smoke checks for Supabase realtime room helpers (no live network).
 * Run: node client/src/lib/roomRealtime.smoke.test.js
 */
import assert from 'node:assert/strict';

function resolveRejoinTargetSync(localSession, remote) {
  if (localSession?.roomId) {
    return {
      roomId: localSession.roomId,
      playerName: localSession.playerName || '',
      gameType: localSession.gameType || '',
      source: 'local',
    };
  }
  if (!remote?.room_id) return null;
  return {
    roomId: remote.room_id,
    playerName: remote.player_name || '',
    gameType: remote.game_type || '',
    source: 'remote',
  };
}

assert.deepEqual(
  resolveRejoinTargetSync({ roomId: 'r1', playerName: 'A' }, { room_id: 'r2' }),
  { roomId: 'r1', playerName: 'A', gameType: '', source: 'local' },
);
assert.deepEqual(
  resolveRejoinTargetSync(null, { room_id: 'r9', player_name: 'Bob', game_type: 'Ludo' }),
  { roomId: 'r9', playerName: 'Bob', gameType: 'Ludo', source: 'remote' },
);
assert.equal(resolveRejoinTargetSync(null, null), null);

console.log('roomRealtime.smoke.test.js: ok');
