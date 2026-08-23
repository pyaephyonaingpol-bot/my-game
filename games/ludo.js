const { GameEngine, occupiedSeats } = require('./GameEngine');

const TRACK_LENGTH = 57;

class LudoEngine extends GameEngine {
  constructor() {
    super('Ludo', {
      usesDealerRotation: false,
      usesCommission: false,
      usesPot: false,
    });
  }

  initRoom(room) {
    super.initRoom(room);
    room.dealerId = null;
    room.dealerRotationCount = 0;
    room.totalCommissionCents = 0;
    room.game = {
      turnPlayerId: room.hostId,
      lastRoll: null,
      positions: new Map([[room.hostId, 0]]),
      winnerId: null,
    };
  }

  onPlayerJoin(room, playerId) {
    room.game.positions.set(playerId, 0);
    if (!room.game.turnPlayerId) {
      room.game.turnPlayerId = playerId;
    }
  }

  onPlayerLeave(room, playerId) {
    room.game.positions.delete(playerId);
    if (room.game.turnPlayerId === playerId) {
      room.game.turnPlayerId = occupiedSeats(room)[0] || null;
    }
  }

  extraPublicState(room) {
    return {
      dealerId: null,
      dealerRotationCount: 0,
      dealerRotationLimit: null,
      totalCommission: 0,
      pot: 0,
      roundsPlayed: room.roundsPlayed,
      ludo: {
        turnPlayerId: room.game.turnPlayerId,
        lastRoll: room.game.lastRoll,
        winnerId: room.game.winnerId,
        positions: Object.fromEntries(room.game.positions),
      },
    };
  }

  publicPlayer(player, room) {
    return {
      ...super.publicPlayer(player, room),
      isDealer: false,
      isTurn: room.game.turnPlayerId === player.id,
      position: room.game.positions.get(player.id) || 0,
    };
  }

  nextTurn(room) {
    const seats = occupiedSeats(room);
    if (seats.length === 0) {
      room.game.turnPlayerId = null;
      return;
    }
    const currentIndex = seats.indexOf(room.game.turnPlayerId);
    const start = currentIndex >= 0 ? currentIndex : 0;
    room.game.turnPlayerId = seats[(start + 1) % seats.length];
  }

  handle(action, { room, socket }) {
    if (action !== 'roll') {
      return super.handle(action);
    }

    if (room.game.winnerId) {
      return { error: 'This Ludo match is already finished.' };
    }
    if (socket.id !== room.game.turnPlayerId) {
      return { error: 'Wait for your turn to roll.' };
    }

    const roll = 1 + Math.floor(Math.random() * 6);
    const current = room.game.positions.get(socket.id) || 0;
    const next = Math.min(TRACK_LENGTH, current + roll);
    room.game.positions.set(socket.id, next);
    room.game.lastRoll = roll;
    room.roundsPlayed += 1;

    let winnerId = null;
    if (next >= TRACK_LENGTH) {
      winnerId = socket.id;
      room.game.winnerId = winnerId;
    } else {
      this.nextTurn(room);
    }

    return {
      broadcast: {
        event: 'game:ludoRolled',
        data: {
          gameType: this.gameType,
          playerId: socket.id,
          roll,
          position: next,
          turnPlayerId: room.game.turnPlayerId,
          winnerId,
        },
      },
    };
  }
}

module.exports = { LudoEngine };
