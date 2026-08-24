const { CardBankerEngine } = require('./cardBankerEngine');
const { COMMISSION_RATE, fromCents } = require('./GameEngine');
const { createDeck, shuffle, formatCard } = require('./cards');

/**
 * Base engine for card games that deal hands, compare them, and settle the pot.
 * Round flow: waiting → dealt (cards visible to each player) → settled (showdown).
 */
class CardShowdownEngine extends CardBankerEngine {
  constructor(gameType, { cardsPerPlayer, evaluateHand, findWinners }) {
    super(gameType);
    this.rules.usesShowdown = true;
    this.rules.cardsPerPlayer = cardsPerPlayer;
    this.evaluateHand = evaluateHand;
    this.findWinners = findWinners;
  }

  initRoom(room) {
    super.initRoom(room);
    room.game.phase = 'waiting';
    room.game.hands = new Map();
    room.game.lastShowdown = null;
  }

  extraPublicState(room) {
    const playerHands = [];
    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = room.game.hands.get(playerId);
      const player = room.players.get(playerId);
      if (!cards) {
        playerHands.push({
          playerId,
          playerName: player.name,
          cardCount: 0,
          cards: null,
          label: null,
        });
        continue;
      }

      const revealed = room.game.phase === 'settled';
      let label = null;
      if (revealed) {
        label = this.evaluateHand(cards).label;
      }

      playerHands.push({
        playerId,
        playerName: player.name,
        cardCount: cards.length,
        cards: revealed ? cards.map(formatCard) : null,
        label,
      });
    }

    return {
      ...super.extraPublicState(room),
      roundPhase: room.game.phase,
      playerHands,
      lastShowdown: room.game.lastShowdown,
    };
  }

  getPrivateState(room, playerId) {
    const cards = room.game.hands.get(playerId);
    if (!cards || room.game.phase === 'waiting') {
      return { myHand: null };
    }

    const evaluation = this.evaluateHand(cards);
    return {
      myHand: {
        cards: cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
      },
    };
  }

  dealHands(room) {
    const seats = room.seatOrder.filter((id) => room.players.has(id));
    const deck = shuffle(createDeck());
    const hands = new Map();

    for (const playerId of seats) {
      const cards = [];
      for (let i = 0; i < this.rules.cardsPerPlayer; i += 1) {
        cards.push(deck.pop());
      }
      hands.set(playerId, cards);
    }

    return hands;
  }

  formatPublicHands(room, winnerIds) {
    const publicHands = [];
    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = room.game.hands.get(playerId);
      if (!cards) continue;

      const evaluation = this.evaluateHand(cards);
      const player = room.players.get(playerId);
      publicHands.push({
        playerId,
        playerName: player.name,
        cards: cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
        won: winnerIds.includes(playerId),
      });
    }
    return publicHands;
  }

  settleShowdown(room, winnerIds) {
    const potCents = room.potCents;
    const commissionCents = Math.round(potCents * COMMISSION_RATE);
    const netCents = potCents - commissionCents;
    const share = Math.floor(netCents / winnerIds.length);
    const remainder = netCents - share * winnerIds.length;

    winnerIds.forEach((playerId, index) => {
      const extra = index === 0 ? remainder : 0;
      room.players.get(playerId).balanceCents += share + extra;
    });

    room.totalCommissionCents += commissionCents;
    room.potCents = 0;
    room.bets.clear();

    return { potCents, commissionCents, netCents };
  }

  startRound(room, socket) {
    if (socket.id !== room.dealerId) {
      return { error: 'Only the current dealer can start a round.' };
    }
    if (room.players.size < 2) {
      return { error: `${this.gameType} needs at least 2 players.` };
    }
    if (room.game.phase === 'dealt') {
      return { error: 'A round is already in progress. Settle the showdown first.' };
    }

    room.game.hands = this.dealHands(room);
    room.game.phase = 'dealt';
    room.game.lastShowdown = null;

    return {
      broadcast: {
        event: 'game:roundStarted',
        data: {
          gameType: this.gameType,
          cardsPerPlayer: this.rules.cardsPerPlayer,
          dealerId: room.dealerId,
        },
      },
    };
  }

  showdown(room, socket) {
    if (socket.id !== room.dealerId) {
      return { error: 'Only the current dealer can settle the showdown.' };
    }
    if (room.players.size < 2) {
      return { error: `${this.gameType} needs at least 2 players.` };
    }
    if (room.game.phase !== 'dealt') {
      return { error: 'Start a round and deal cards before settling the showdown.' };
    }
    if (room.potCents <= 0) {
      return { error: 'Players must bet before the showdown.' };
    }

    const playerHands = [];
    for (const [playerId, cards] of room.game.hands) {
      if (!room.players.has(playerId)) continue;
      playerHands.push({
        playerId,
        playerName: room.players.get(playerId).name,
        cards,
      });
    }

    const winners = this.findWinners(playerHands);
    const winnerIds = winners.map((entry) => entry.playerId);
    const settlement = this.settleShowdown(room, winnerIds);
    const previousDealerId = room.dealerId;
    const rotated = this.advanceDealerRotation(room);

    const publicHands = this.formatPublicHands(room, winnerIds);
    room.game.lastShowdown = { hands: publicHands, winnerIds };
    room.game.phase = 'waiting';

    const winnerNames = winnerIds.map((id) => room.players.get(id).name);

    return {
      broadcast: {
        event: 'game:roundResult',
        data: {
          gameType: this.gameType,
          winnerId: winnerIds[0],
          winnerIds,
          winnerName: winnerNames.join(', '),
          pot: fromCents(settlement.potCents),
          commission: fromCents(settlement.commissionCents),
          netWinnings: fromCents(settlement.netCents),
          dealerRotationCount: room.dealerRotationCount,
          totalCommission: fromCents(room.totalCommissionCents),
          dealerRotated: rotated,
          previousDealerId,
          dealerId: room.dealerId,
          hands: publicHands,
        },
      },
    };
  }

  endRound(room, socket, _payload) {
    return this.showdown(room, socket);
  }

  handle(action, ctx) {
    if (action === 'bet') return this.placeBet(ctx.room, ctx.socket, ctx.payload);
    if (action === 'startRound') return this.startRound(ctx.room, ctx.socket);
    if (action === 'endRound' || action === 'deal' || action === 'showdown') {
      return this.showdown(ctx.room, ctx.socket);
    }
    return super.handle(action, ctx);
  }
}

module.exports = { CardShowdownEngine };
