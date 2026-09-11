const { CardBankerEngine } = require('./cardBankerEngine');
const { COMMISSION_RATE, fromCents } = require('./GameEngine');
const { createDeck, shuffle, formatCard } = require('./cards');
const { TABLE_SEAT_COUNT } = require('./tableConstants');
const {
  createEmptySeatSlots,
  seatedPlayers,
  publicSeatSlots,
  seatIndexForPlayer,
} = require('./tableSeats');

const DEAL_ANIMATION_MS_PER_CARD = 180;

/**
 * Base engine for card games that deal hands, compare them, and settle the pot.
 * Round flow: waiting → dealt (cards visible to each player) → settled (showdown).
 */
class CardShowdownEngine extends CardBankerEngine {
  constructor(gameType, { cardsPerPlayer, evaluateHand, findWinners }) {
    super(gameType);
    this.rules.usesShowdown = true;
    this.rules.cardsPerPlayer = cardsPerPlayer;
    this.rules.tableSeats = TABLE_SEAT_COUNT;
    this.evaluateHand = evaluateHand;
    this.findWinners = findWinners;
  }

  initRoom(room) {
    super.initRoom(room);
    room.seatSlots = createEmptySeatSlots();
    room.game.phase = 'waiting';
    room.game.hands = new Map();
    room.game.lastShowdown = null;
    room.game.revealed = false;
  }

  onPlayerJoin(room, playerId) {
    super.onPlayerJoin(room);
    const { assignSeat } = require('./tableSeats');
    assignSeat(room, playerId);
  }

  onPlayerLeave(room, playerId) {
    const { freeSeat } = require('./tableSeats');
    freeSeat(room, playerId);
    super.onPlayerLeave(room, playerId);
  }

  publicPlayer(player, room) {
    return {
      ...super.publicPlayer(player, room),
      seatIndex: seatIndexForPlayer(room, player.id),
    };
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
          seatIndex: seatIndexForPlayer(room, playerId),
          cardCount: 0,
          cards: null,
          label: null,
        });
        continue;
      }

      const revealed = room.game.revealed;
      let label = null;
      if (revealed) {
        label = this.evaluateHand(cards).label;
      }

      playerHands.push({
        playerId,
        playerName: player.name,
        seatIndex: seatIndexForPlayer(room, playerId),
        cardCount: cards.length,
        cards: revealed ? cards.map(formatCard) : null,
        label,
      });
    }

    return {
      ...super.extraPublicState(room),
      roundPhase: room.game.phase,
      tableSeats: TABLE_SEAT_COUNT,
      seatSlots: publicSeatSlots(room),
      revealed: room.game.revealed,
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
    const seats = seatedPlayers(room);
    const deck = shuffle(createDeck());
    const hands = new Map();
    const count = Number(this.rules.cardsPerPlayer) || 0;

    if (count <= 0) {
      throw new Error(`${this.gameType} has invalid cardsPerPlayer.`);
    }

    for (const { playerId } of seats) {
      const cards = [];
      for (let i = 0; i < count; i += 1) {
        if (deck.length === 0) {
          throw new Error('Deck exhausted while dealing.');
        }
        cards.push(deck.pop());
      }
      hands.set(playerId, cards);
    }

    return hands;
  }

  buildDealDeliveries(room) {
    const deliveries = [];
    let delayMs = 0;
    const seats = seatedPlayers(room);

    for (let cardIndex = 0; cardIndex < this.rules.cardsPerPlayer; cardIndex += 1) {
      for (const { playerId, seatIndex } of seats) {
        const cards = room.game.hands.get(playerId);
        if (!cards?.[cardIndex]) continue;

        deliveries.push({
          playerId,
          seatIndex,
          card: formatCard(cards[cardIndex]),
          cardIndex,
          delayMs,
        });
        delayMs += DEAL_ANIMATION_MS_PER_CARD;
      }
    }

    return deliveries;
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
    room.game.revealed = false;

    const deliveries = this.buildDealDeliveries(room);

    return {
      broadcast: {
        event: 'game:roundStarted',
        data: {
          gameType: this.gameType,
          cardsPerPlayer: this.rules.cardsPerPlayer,
          dealerId: room.dealerId,
        },
      },
      extraBroadcasts: [
        {
          event: 'game:cardsDealt',
          data: {
            gameType: this.gameType,
            cardsPerPlayer: this.rules.cardsPerPlayer,
            deliveries,
          },
        },
      ],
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
    room.game.revealed = true;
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
