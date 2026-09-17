const {
  GameEngine,
  DEALER_ROTATION_ROUNDS,
  COMMISSION_RATE,
  toCents,
  fromCents,
  occupiedSeats,
} = require('./GameEngine');
const { seatIndexForPlayer } = require('./tableSeats');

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

  /**
   * Next Bank/Dealer in clockwise table-seat order when seats exist,
   * otherwise fall back to join-order seatOrder.
   */
  rotateDealer(room) {
    if (Array.isArray(room.seatSlots) && room.seatSlots.length > 0) {
      const seatCount = room.seatSlots.length;
      const currentSeat = room.seatSlots.indexOf(room.dealerId);
      const start = currentSeat >= 0 ? currentSeat : -1;

      for (let offset = 1; offset <= seatCount; offset += 1) {
        const seatIndex = (start + offset + seatCount) % seatCount;
        const playerId = room.seatSlots[seatIndex];
        if (playerId && room.players.has(playerId)) {
          room.dealerId = playerId;
          return;
        }
      }

      room.dealerId = null;
      return;
    }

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

    if (Array.isArray(room.seatSlots) && room.seatSlots.length > 0) {
      for (let seatIndex = 0; seatIndex < room.seatSlots.length; seatIndex += 1) {
        const playerId = room.seatSlots[seatIndex];
        if (playerId && room.players.has(playerId)) {
          room.dealerId = playerId;
          return;
        }
      }
      room.dealerId = null;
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
      // Clear first so ensureDealer picks the next clockwise/lowest seat
      // even while this player is still being removed from the room map.
      room.dealerId = null;
      this.ensureDealer(room);
      room.dealerRotationCount = 0;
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
      ...this.bankRotationPublicState(room),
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
          seatIndex: seatIndexForPlayer(room, socket.id),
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

  /**
   * Strict "5 rounds then change Bank" (၅ ခါ ၁ bank ပြောင်း).
   * Increments the current Banker's completed-round counter after each settled
   * round; on the 5th completion, rotates Bank clockwise and resets the counter.
   * Does not reset room players, balances, or seats.
   */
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

  /** Public Bank/Dealer tenure counters for UI (Round X/5). */
  bankRotationPublicState(room) {
    const limit = DEALER_ROTATION_ROUNDS;
    const completed = Math.max(0, Number(room.dealerRotationCount) || 0);
    const remaining = Math.max(0, limit - completed);
    // Round number the current Bank is on / about to play (1..limit).
    const bankRound = Math.min(completed + 1, limit);

    return {
      dealerRotationCount: completed,
      dealerRotationLimit: limit,
      bankRoundsCompleted: completed,
      bankRoundsLimit: limit,
      bankRound,
      bankRoundsRemaining: remaining,
      bankRoundLabel: `Round ${bankRound}/${limit}`,
    };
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
    const rotation = this.bankRotationPublicState(room);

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
          ...rotation,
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
