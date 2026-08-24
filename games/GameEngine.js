const STARTING_BALANCE_CENTS = 100_000;
const DEALER_ROTATION_ROUNDS = 5;
const COMMISSION_RATE = 0.02;

function toCents(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

function fromCents(cents) {
  return Math.round(Number(cents) || 0) / 100;
}

function occupiedSeats(room) {
  return room.seatOrder.filter((id) => room.players.has(id));
}

class GameEngine {
  constructor(gameType, rules = {}) {
    this.gameType = gameType;
    this.rules = {
      usesDealerRotation: false,
      usesCommission: false,
      dealerRotationLimit: null,
      usesPot: false,
      usesShowdown: false,
      ...rules,
    };
  }

  initRoom(room) {
    room.gameType = this.gameType;
    room.roundsPlayed = 0;
    room.game = {};
  }

  createPlayer(id, name) {
    return {
      id,
      name,
      balanceCents: STARTING_BALANCE_CENTS,
    };
  }

  onPlayerJoin(_room, _playerId) {}

  onPlayerLeave(_room, _playerId) {}

  publicPlayer(player, _room) {
    return {
      id: player.id,
      name: player.name,
      balance: fromCents(player.balanceCents),
      isDealer: false,
      isBot: Boolean(player.isBot),
    };
  }

  extraPublicState(_room) {
    return {};
  }

  handle(action) {
    return { error: `"${action}" is not supported for ${this.gameType}.` };
  }
}

module.exports = {
  GameEngine,
  STARTING_BALANCE_CENTS,
  DEALER_ROTATION_ROUNDS,
  COMMISSION_RATE,
  toCents,
  fromCents,
  occupiedSeats,
};
