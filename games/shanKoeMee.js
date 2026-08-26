const { CardBankerEngine } = require('./cardBankerEngine');
const { COMMISSION_RATE, fromCents } = require('./GameEngine');
const { createDeck, shuffle, formatCard } = require('./cards');
const { TABLE_SEAT_COUNT } = require('./tableConstants');
const {
  createEmptySeatSlots,
  seatedPlayers,
  publicSeatSlots,
  seatIndexForPlayer,
  assignSeat,
  freeSeat,
} = require('./tableSeats');
const {
  evaluateShanKoeMeeHand,
  findShanKoeMeeWinners,
  isAutoShan,
  shanKoeMeePoints,
} = require('./shanKoeMeeHands');

const DEAL_ANIMATION_MS_PER_CARD = 160;
const INITIAL_CARDS = 2;
const MAX_CARDS = 3;

/**
 * Shan Koe Mee state machine:
 *   waiting  → startRound deals exactly 2 cards
 *   drawing  → each player Hit (3rd card) or Stay; AutoShan (8/9) auto-stays
 *   ready    → all decisions done; dealer can showdown (after bets)
 *   waiting  → after showdown (hands cleared; results in lastShowdown)
 */
class ShanKoeMeeEngine extends CardBankerEngine {
  constructor() {
    super('Shan Koe Mee');
    this.rules.usesShowdown = true;
    this.rules.cardsPerPlayer = INITIAL_CARDS;
    this.rules.maxCardsPerPlayer = MAX_CARDS;
    this.rules.allowsHit = true;
    this.rules.tableSeats = TABLE_SEAT_COUNT;
    this.evaluateHand = evaluateShanKoeMeeHand;
    this.findWinners = findShanKoeMeeWinners;
  }

  resetRoundState(room) {
    room.game.phase = 'waiting';
    room.game.hands = new Map();
    room.game.deck = [];
    room.game.decisions = new Map();
    room.game.revealed = false;
  }

  initRoom(room) {
    super.initRoom(room);
    room.seatSlots = createEmptySeatSlots();
    room.game.lastShowdown = null;
    this.resetRoundState(room);
  }

  onPlayerJoin(room, playerId) {
    super.onPlayerJoin(room);
    assignSeat(room, playerId);
  }

  onPlayerLeave(room, playerId) {
    freeSeat(room, playerId);
    room.game.hands?.delete(playerId);
    room.game.decisions?.delete(playerId);
    if (room.game.phase === 'drawing') {
      this.maybeAdvanceToReady(room);
    }
    super.onPlayerLeave(room, playerId);
  }

  publicPlayer(player, room) {
    const decision = room.game.decisions?.get(player.id) || null;
    const cards = room.game.hands?.get(player.id) || [];
    return {
      ...super.publicPlayer(player, room),
      seatIndex: seatIndexForPlayer(room, player.id),
      decision,
      cardCount: cards.length,
      needsDecision:
        room.game.phase === 'drawing' &&
        decision === 'pending' &&
        !isAutoShan(cards),
    };
  }

  extraPublicState(room) {
    const inPlay = room.game.phase === 'drawing' || room.game.phase === 'ready';
    const playerHands = [];

    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = room.game.hands.get(playerId);
      const player = room.players.get(playerId);
      const decision = room.game.decisions.get(playerId) || null;

      if (!cards || !inPlay) {
        playerHands.push({
          playerId,
          playerName: player.name,
          seatIndex: seatIndexForPlayer(room, playerId),
          cardCount: 0,
          cards: null,
          label: null,
          points: null,
          decision: inPlay ? decision : null,
          autoShan: false,
        });
        continue;
      }

      const revealed = room.game.revealed;
      const autoShan = isAutoShan(cards);
      const evaluation = revealed ? evaluateShanKoeMeeHand(cards) : null;

      playerHands.push({
        playerId,
        playerName: player.name,
        seatIndex: seatIndexForPlayer(room, playerId),
        cardCount: cards.length,
        cards: revealed ? cards.map(formatCard) : null,
        label: evaluation?.label || null,
        points: evaluation?.points ?? null,
        decision,
        autoShan,
      });
    }

    const pendingCount = [...room.game.decisions.values()].filter(
      (d) => d === 'pending',
    ).length;

    return {
      ...super.extraPublicState(room),
      roundPhase: room.game.phase,
      tableSeats: TABLE_SEAT_COUNT,
      seatSlots: publicSeatSlots(room),
      revealed: room.game.revealed,
      playerHands,
      lastShowdown: room.game.lastShowdown,
      pendingDecisions: pendingCount,
      allowsHit: true,
      initialCards: INITIAL_CARDS,
      maxCards: MAX_CARDS,
    };
  }

  getPrivateState(room, playerId) {
    const cards = room.game.hands.get(playerId);
    const phase = room.game.phase;
    if (!cards || phase === 'waiting') {
      return { myHand: null, myDecision: null, canHit: false, canStay: false };
    }

    const evaluation = evaluateShanKoeMeeHand(cards);
    const decision = room.game.decisions.get(playerId) || null;
    const canAct = phase === 'drawing' && decision === 'pending' && !evaluation.autoShan;

    return {
      myHand: {
        cards: cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
        cardCount: cards.length,
        autoShan: evaluation.autoShan,
        multiplier: evaluation.multiplier,
      },
      myDecision: decision,
      canHit: canAct && cards.length === INITIAL_CARDS,
      canStay: canAct,
    };
  }

  dealInitialHands(room) {
    const seats = seatedPlayers(room);
    const deck = shuffle(createDeck());
    const hands = new Map();
    const decisions = new Map();

    for (const { playerId } of seats) {
      const cards = [deck.pop(), deck.pop()];
      if (cards.length !== INITIAL_CARDS) {
        throw new Error('Failed to deal 2 cards.');
      }
      hands.set(playerId, cards);
      decisions.set(playerId, isAutoShan(cards) ? 'autoshan' : 'pending');
    }

    room.game.deck = deck;
    room.game.hands = hands;
    room.game.decisions = decisions;
    return hands;
  }

  buildDealDeliveries(room) {
    const deliveries = [];
    let delayMs = 0;
    const seats = seatedPlayers(room);

    for (let cardIndex = 0; cardIndex < INITIAL_CARDS; cardIndex += 1) {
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

  allDecisionsDone(room) {
    if (room.game.decisions.size === 0) return false;
    for (const playerId of room.players.keys()) {
      if (!room.game.hands.has(playerId)) continue;
      const decision = room.game.decisions.get(playerId);
      if (!decision || decision === 'pending') return false;
    }
    return true;
  }

  maybeAdvanceToReady(room) {
    if (room.game.phase === 'drawing' && this.allDecisionsDone(room)) {
      room.game.phase = 'ready';
      return true;
    }
    return false;
  }

  startRound(room, socket) {
    if (socket.id !== room.dealerId) {
      return { error: 'Only the current dealer can start a round.' };
    }
    if (room.players.size < 2) {
      return { error: 'Shan Koe Mee needs at least 2 players.' };
    }
    if (room.game.phase !== 'waiting') {
      return { error: 'A round is already in progress.' };
    }

    this.dealInitialHands(room);
    room.game.phase = 'drawing';
    room.game.lastShowdown = null;
    room.game.revealed = false;

    // Verify every seated player has exactly 2 cards.
    for (const { playerId } of seatedPlayers(room)) {
      const cards = room.game.hands.get(playerId);
      if (!cards || cards.length !== INITIAL_CARDS) {
        this.resetRoundState(room);
        return { error: 'Deal failed — each player must receive exactly 2 cards.' };
      }
    }

    if (this.allDecisionsDone(room)) {
      room.game.phase = 'ready';
    }

    return {
      broadcast: {
        event: 'game:roundStarted',
        data: {
          gameType: this.gameType,
          cardsPerPlayer: INITIAL_CARDS,
          dealerId: room.dealerId,
          phase: room.game.phase,
        },
      },
      extraBroadcasts: [
        {
          event: 'game:cardsDealt',
          data: {
            gameType: this.gameType,
            cardsPerPlayer: INITIAL_CARDS,
            deliveries: this.buildDealDeliveries(room),
            phase: room.game.phase,
            append: false,
          },
        },
      ],
    };
  }

  hit(room, socket) {
    const playerId = socket.id;
    if (room.game.phase !== 'drawing') {
      return { error: 'Drawing is not open right now.' };
    }
    if (room.game.decisions.get(playerId) !== 'pending') {
      return { error: 'You already decided this round.' };
    }

    const cards = room.game.hands.get(playerId);
    if (!cards) return { error: 'No hand to draw for.' };
    if (cards.length !== INITIAL_CARDS) {
      return { error: 'You can only draw a 3rd card from a 2-card hand.' };
    }
    if (isAutoShan(cards)) {
      return { error: 'AutoShan (8/9) — you cannot draw a third card.' };
    }
    if (!room.game.deck.length) {
      return { error: 'Deck is empty.' };
    }

    const drawn = room.game.deck.pop();
    cards.push(drawn);
    room.game.decisions.set(playerId, 'hit');
    const becameReady = this.maybeAdvanceToReady(room);
    const seatIndex = seatIndexForPlayer(room, playerId);
    const evaluation = evaluateShanKoeMeeHand(cards);

    return {
      broadcast: {
        event: 'game:playerHit',
        data: {
          gameType: this.gameType,
          playerId,
          seatIndex,
          cardCount: cards.length,
          points: evaluation.points,
          label: evaluation.label,
          phase: room.game.phase,
          becameReady,
        },
      },
      extraBroadcasts: [
        {
          event: 'game:cardsDealt',
          data: {
            gameType: this.gameType,
            cardsPerPlayer: cards.length,
            append: true,
            deliveries: [
              {
                playerId,
                seatIndex,
                card: formatCard(drawn),
                cardIndex: 2,
                delayMs: 0,
              },
            ],
          },
        },
      ],
    };
  }

  stay(room, socket) {
    const playerId = socket.id;
    if (room.game.phase !== 'drawing') {
      return { error: 'Drawing is not open right now.' };
    }
    if (room.game.decisions.get(playerId) !== 'pending') {
      return { error: 'You already decided this round.' };
    }

    const cards = room.game.hands.get(playerId);
    if (!cards || cards.length < INITIAL_CARDS) {
      return { error: 'No hand to stay with.' };
    }

    const autoShan = isAutoShan(cards);
    room.game.decisions.set(playerId, autoShan ? 'autoshan' : 'stay');
    const becameReady = this.maybeAdvanceToReady(room);
    const evaluation = evaluateShanKoeMeeHand(cards);

    return {
      broadcast: {
        event: 'game:playerStay',
        data: {
          gameType: this.gameType,
          playerId,
          seatIndex: seatIndexForPlayer(room, playerId),
          cardCount: cards.length,
          points: evaluation.points,
          label: evaluation.label,
          phase: room.game.phase,
          becameReady,
        },
      },
    };
  }

  formatPublicHands(room, winnerIds) {
    const publicHands = [];
    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = room.game.hands.get(playerId);
      if (!cards) continue;

      const evaluation = evaluateShanKoeMeeHand(cards);
      const player = room.players.get(playerId);
      publicHands.push({
        playerId,
        playerName: player.name,
        seatIndex: seatIndexForPlayer(room, playerId),
        cards: cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
        multiplier: evaluation.multiplier,
        cardCount: cards.length,
        autoShan: evaluation.autoShan,
        won: winnerIds.includes(playerId),
      });
    }
    return publicHands;
  }

  settleShowdown(room, winnerIds) {
    const potCents = room.potCents;
    const commissionCents = Math.round(potCents * COMMISSION_RATE);
    const netCents = potCents - commissionCents;
    const share = Math.floor(netCents / Math.max(1, winnerIds.length));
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
      return { error: 'Only the current dealer can settle the showdown.' };
    }
    if (room.players.size < 2) {
      return { error: 'Shan Koe Mee needs at least 2 players.' };
    }
    if (room.game.phase !== 'ready' && room.game.phase !== 'drawing') {
      return { error: 'Finish dealing and Hit/Stay before showdown.' };
    }
    if (room.game.phase === 'drawing' && !this.allDecisionsDone(room)) {
      return { error: 'Wait until every player Hits or Stays.' };
    }
    if (room.potCents <= 0) {
      return { error: 'Players must bet before the showdown.' };
    }

    for (const [playerId, decision] of room.game.decisions) {
      if (decision === 'pending') {
        room.game.decisions.set(playerId, 'stay');
      }
    }
    room.game.phase = 'ready';

    const playerHands = [];
    for (const [playerId, cards] of room.game.hands) {
      if (!room.players.has(playerId)) continue;
      if (cards.length < 2 || cards.length > 3) continue;
      playerHands.push({
        playerId,
        playerName: room.players.get(playerId).name,
        cards,
      });
    }

    if (playerHands.length < 2) {
      return { error: 'Not enough valid hands for showdown.' };
    }

    const winners = findShanKoeMeeWinners(playerHands);
    const winnerIds = winners.map((entry) => entry.playerId);
    const settlement = this.settleShowdown(room, winnerIds);
    const previousDealerId = room.dealerId;
    const rotated = this.advanceDealerRotation(room);

    const publicHands = this.formatPublicHands(room, winnerIds);
    room.game.lastShowdown = {
      hands: publicHands,
      winnerIds,
      winnerName: winnerIds.map((id) => room.players.get(id).name).join(', '),
    };

    // Clear live table hands so seats don't keep overlapping face-up cards.
    this.resetRoundState(room);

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

  handle(action, ctx) {
    if (action === 'bet') return this.placeBet(ctx.room, ctx.socket, ctx.payload);
    if (action === 'startRound') return this.startRound(ctx.room, ctx.socket);
    if (action === 'hit' || action === 'draw') return this.hit(ctx.room, ctx.socket);
    if (action === 'stay' || action === 'stand') return this.stay(ctx.room, ctx.socket);
    if (action === 'endRound' || action === 'deal' || action === 'showdown') {
      return this.showdown(ctx.room, ctx.socket);
    }
    return super.handle(action, ctx);
  }
}

module.exports = { ShanKoeMeeEngine };
