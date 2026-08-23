const {
  GameEngine,
  DEALER_ROTATION_ROUNDS,
  COMMISSION_RATE,
  toCents,
  fromCents,
  occupiedSeats,
} = require('./GameEngine');

class CardBankerEngine extends GameEngine {
  constructor(gameType) {
    super(gameType, {
      usesDealerRotation: true,
      usesCommission: true,
      dealerRotationLimit: DEALER_ROTATION_ROUNDS,
      usesPot: true,
    });
  }

  initRoom(room) {
    super.initRoom(room);
    room.dealerId = room.hostId;
    room.dealerRotationCount = 0;
    room.totalCommissionCents = 0;
    room.potCents = 0;
    room.bets = new Map();
  }

  rotateDealer(room) {
    const seats = occupiedSeats(room);
    if (seats.length === 0) {
      room.dealerId = null;
      return;
    }

    const currentIndex = seats.indexOf(room.dealerId);
    const start = currentIndex >= 0 ? currentIndex : 0;
    room.dealerId = seats[(start + 1) % seats.length];
  }

  ensureDealer(room) {
    if (room.dealerId && room.players.has(room.dealerId)) {
      return;
    }
    room.dealerId = occupiedSeats(room)[0] || null;
  }

  onPlayerJoin(room) {
    this.ensureDealer(room);
  }

  onPlayerLeave(room, playerId) {
    this.refundBet(room, playerId);
    if (room.dealerId === playerId) {
      this.ensureDealer(room);
    }
  }

  refundBet(room, playerId) {
    const betCents = room.bets.get(playerId) || 0;
    if (betCents <= 0) return;

    const player = room.players.get(playerId);
    if (player) {
      player.balanceCents += betCents;
    }
    room.potCents = Math.max(0, room.potCents - betCents);
    room.bets.delete(playerId);
  }

  publicPlayer(player, room) {
    return {
      ...super.publicPlayer(player, room),
      isDealer: room.dealerId === player.id,
    };
  }

  extraPublicState(room) {
    return {
      dealerId: room.dealerId,
      dealerRotationCount: room.dealerRotationCount,
      dealerRotationLimit: DEALER_ROTATION_ROUNDS,
      totalCommission: fromCents(room.totalCommissionCents),
      pot: fromCents(room.potCents),
      roundsPlayed: room.roundsPlayed,
    };
  }

  placeBet(room, socket, payload) {
    const player = room.players.get(socket.id);
    const amountCents = toCents(payload.amount);
    if (!amountCents) {
      return { error: 'Bet amount must be a positive number.' };
    }
    if (player.balanceCents < amountCents) {
      return { error: 'Insufficient balance for that bet.' };
    }

    player.balanceCents -= amountCents;
    room.potCents += amountCents;
    room.bets.set(socket.id, (room.bets.get(socket.id) || 0) + amountCents);

    return {
      broadcast: {
        event: 'game:betPlaced',
        data: {
          gameType: this.gameType,
          playerId: socket.id,
          amount: fromCents(amountCents),
          pot: fromCents(room.potCents),
        },
      },
    };
  }

  settleWinningHand(room, winnerId) {
    const winner = room.players.get(winnerId);
    if (!winner) {
      return { error: 'Winner must be a player in this room.' };
    }
    if (room.potCents <= 0) {
      return { error: 'There is no pot to settle. Players must bet first.' };
    }

    const potCents = room.potCents;
    const commissionCents = Math.round(potCents * COMMISSION_RATE);
    const netCents = potCents - commissionCents;

    winner.balanceCents += netCents;
    room.totalCommissionCents += commissionCents;
    room.potCents = 0;
    room.bets.clear();

    return { winnerId, potCents, commissionCents, netCents };
  }

  advanceDealerRotation(room) {
    room.roundsPlayed += 1;
    room.dealerRotationCount += 1;

    let rotated = false;
    if (room.dealerRotationCount >= DEALER_ROTATION_ROUNDS) {
      this.rotateDealer(room);
      room.dealerRotationCount = 0;
      rotated = true;
    }

    return rotated;
  }

  endRound(room, socket, payload) {
    if (socket.id !== room.dealerId) {
      return { error: 'Only the current dealer can settle a winning hand.' };
    }

    const winnerId = typeof payload.winnerId === 'string' ? payload.winnerId : '';
    const settlement = this.settleWinningHand(room, winnerId);
    if (settlement.error) {
      return settlement;
    }

    const previousDealerId = room.dealerId;
    const rotated = this.advanceDealerRotation(room);

    return {
      broadcast: {
        event: 'game:roundResult',
        data: {
          gameType: this.gameType,
          winnerId: settlement.winnerId,
          winnerName: room.players.get(settlement.winnerId).name,
          pot: fromCents(settlement.potCents),
          commission: fromCents(settlement.commissionCents),
          netWinnings: fromCents(settlement.netCents),
          dealerRotationCount: room.dealerRotationCount,
          totalCommission: fromCents(room.totalCommissionCents),
          dealerRotated: rotated,
          previousDealerId,
          dealerId: room.dealerId,
        },
      },
    };
  }

  handle(action, { room, socket, payload }) {
    if (action === 'bet') return this.placeBet(room, socket, payload);
    if (action === 'endRound') return this.endRound(room, socket, payload);
    return super.handle(action);
  }
}

module.exports = { CardBankerEngine };
