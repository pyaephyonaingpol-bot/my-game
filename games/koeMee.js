const crypto = require('crypto');
const { CardBankerEngine } = require('./cardBankerEngine');
const { COMMISSION_RATE, fromCents } = require('./GameEngine');
const {
  createDeck,
  formatCard,
  evaluateKoeMeeHand,
  findKoeMeeWinners,
} = require('./koeMeeHands');

function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

class KoeMeeEngine extends CardBankerEngine {
  constructor() {
    super('Koe Mee');
    this.rules.usesShowdown = true;
    this.rules.cardsPerPlayer = 3;
  }

  initRoom(room) {
    super.initRoom(room);
    room.game.lastShowdown = null;
  }

  extraPublicState(room) {
    return {
      ...super.extraPublicState(room),
      lastShowdown: room.game.lastShowdown,
    };
  }

  dealHands(room) {
    const seats = room.seatOrder.filter((id) => room.players.has(id));
    const deck = shuffle(createDeck());
    const hands = [];

    for (const playerId of seats) {
      const cards = [deck.pop(), deck.pop(), deck.pop()];
      hands.push({
        playerId,
        playerName: room.players.get(playerId).name,
        cards,
      });
    }

    return hands;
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

  showdown(room, socket) {
    if (socket.id !== room.dealerId) {
      return { error: 'Only the current dealer can deal a Koe Mee showdown.' };
    }
    if (room.players.size < 2) {
      return { error: 'Koe Mee needs at least 2 players.' };
    }
    if (room.potCents <= 0) {
      return { error: 'Players must bet before the 3-card showdown.' };
    }

    const dealt = this.dealHands(room);
    const winners = findKoeMeeWinners(dealt);
    const winnerIds = winners.map((entry) => entry.playerId);
    const settlement = this.settleShowdown(room, winnerIds);
    const previousDealerId = room.dealerId;
    const rotated = this.advanceDealerRotation(room);

    const publicHands = dealt.map((entry) => {
      const evaluation = evaluateKoeMeeHand(entry.cards);
      return {
        playerId: entry.playerId,
        playerName: entry.playerName,
        cards: entry.cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
        won: winnerIds.includes(entry.playerId),
      };
    });

    room.game.lastShowdown = {
      hands: publicHands,
      winnerIds,
    };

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

  endRound(room, socket) {
    return this.showdown(room, socket);
  }

  handle(action, ctx) {
    if (action === 'bet') return this.placeBet(ctx.room, ctx.socket, ctx.payload);
    if (action === 'endRound' || action === 'deal') {
      return this.showdown(ctx.room, ctx.socket);
    }
    return super.handle(action);
  }
}

module.exports = { KoeMeeEngine };
