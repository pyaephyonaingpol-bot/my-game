const { TABLE_SEAT_COUNT } = require('./tableConstants');

function createEmptySeatSlots() {
  return Array(TABLE_SEAT_COUNT).fill(null);
}

function assignSeat(room, playerId) {
  if (!room.seatSlots) {
    room.seatSlots = createEmptySeatSlots();
  }

  const existing = room.seatSlots.indexOf(playerId);
  if (existing >= 0) return existing;

  const openIndex = room.seatSlots.findIndex((seat) => seat === null);
  if (openIndex < 0) return null;

  room.seatSlots[openIndex] = playerId;
  return openIndex;
}

function freeSeat(room, playerId) {
  if (!room.seatSlots) return;

  const index = room.seatSlots.indexOf(playerId);
  if (index >= 0) {
    room.seatSlots[index] = null;
  }
}

function seatIndexForPlayer(room, playerId) {
  if (!room.seatSlots) return null;
  const index = room.seatSlots.indexOf(playerId);
  return index >= 0 ? index : null;
}

function seatedPlayers(room) {
  if (!room.seatSlots) return [];

  return room.seatSlots
    .map((playerId, seatIndex) => {
      if (!playerId || !room.players.has(playerId)) return null;
      return { playerId, seatIndex };
    })
    .filter(Boolean);
}

function publicSeatSlots(room) {
  if (!room.seatSlots) {
    return createEmptySeatSlots().map((_, seatIndex) => ({
      seatIndex,
      playerId: null,
      playerName: null,
      occupied: false,
    }));
  }

  return room.seatSlots.map((playerId, seatIndex) => ({
    seatIndex,
    playerId,
    playerName: playerId ? room.players.get(playerId)?.name : null,
    occupied: Boolean(playerId && room.players.has(playerId)),
  }));
}

module.exports = {
  TABLE_SEAT_COUNT,
  createEmptySeatSlots,
  assignSeat,
  freeSeat,
  seatIndexForPlayer,
  seatedPlayers,
  publicSeatSlots,
};
