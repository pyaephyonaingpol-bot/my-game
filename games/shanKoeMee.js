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
  comparePlayerVsBank,
  isAutoShan,
  shanKoeMeePoints,
} = require('./shanKoeMeeHands');

const DEAL_ANIMATION_MS_PER_CARD = 160;
const INITIAL_CARDS = 2;
const MAX_CARDS = 3;

/**
 * Shan Koe Mee state machine (Bank / Dealer rules):
 *   waiting  → Bank deals exactly 2 cards
 *   drawing  → Hit / Finish / Clear (manual). 2-card 8/9 is AutoShan only if they Finish.
 *   ready    → players bet vs Bank; Bank settles showdown
 *   waiting  → after player-vs-bank payouts; Bank rotates every 5 rounds
 *              (၅ ခါ ၁ bank ပြောင်း) clockwise by seat — room/balances kept
 *
 * Each non-bank player is compared individually against the Bank hand.
 * Ties go to the Bank (traditional house edge).
 */
class ShanKoeMeeEngine extends CardBankerEngine {
  constructor() {
    super('Shan Koe Mee');
    this.rules.usesShowdown = true;
    this.rules.cardsPerPlayer = INITIAL_CARDS;
    this.rules.maxCardsPerPlayer = MAX_CARDS;
    this.rules.allowsHit = true;
    this.rules.versusBank = true;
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
    const isBank = room.dealerId === player.id;
    return {
      ...super.publicPlayer(player, room),
      seatIndex: seatIndexForPlayer(room, player.id),
      decision,
      cardCount: cards.length,
      isBank,
      isDealer: isBank,
      betAgainstBank: fromCents(room.bets.get(player.id) || 0),
      needsDecision:
        room.game.phase === 'drawing' && decision === 'pending',
    };
  }

  extraPublicState(room) {
    const inPlay = room.game.phase === 'drawing' || room.game.phase === 'ready';
    const banker = room.dealerId ? room.players.get(room.dealerId) : null;
    const playerHands = [];

    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = room.game.hands.get(playerId);
      const player = room.players.get(playerId);
      const decision = room.game.decisions.get(playerId) || null;
      const isBank = playerId === room.dealerId;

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
          isBank,
          betAgainstBank: fromCents(room.bets.get(playerId) || 0),
        });
        continue;
      }

      const revealed = room.game.revealed;
      // Natural 8/9 is scored at reveal; until then don't advertise it on other seats.
      const evaluation = revealed ? evaluateShanKoeMeeHand(cards) : null;
      const autoShan = revealed ? isAutoShan(cards) : false;

      playerHands.push({
        playerId,
        playerName: player.name,
        seatIndex: seatIndexForPlayer(room, playerId),
        cardCount: cards.length,
        cards: revealed ? cards.map(formatCard) : null,
        label: revealed ? evaluation?.label || null : null,
        points: revealed ? evaluation?.points ?? null : null,
        decision,
        autoShan,
        natural: autoShan,
        isBank,
        betAgainstBank: fromCents(room.bets.get(playerId) || 0),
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
      versusBank: true,
      bankerId: room.dealerId,
      bankerName: banker?.name || null,
      bankSeatIndex: seatIndexForPlayer(room, room.dealerId),
      totalAgainstBank: fromCents(room.potCents),
      initialCards: INITIAL_CARDS,
      maxCards: MAX_CARDS,
      naturalCount: 0,
      // Drawing is never skipped for 8/9 — Finish claims AutoShan; Hit declines it.
      naturalRound: false,
      suitPowerOrder: '♠ > ♥ > ♦ > ♣',
    };
  }

  /**
   * Players bet against the Bank. The Bank seat cannot place a vs-bank wager.
   */
  placeBet(room, socket, payload) {
    if (socket.id === room.dealerId) {
      return { error: 'The Bank does not bet against itself. Other players bet vs Bank.' };
    }
    return super.placeBet(room, socket, payload);
  }

  getPrivateState(room, playerId) {
    const cards = room.game.hands.get(playerId);
    const phase = room.game.phase;
    if (!cards || phase === 'waiting') {
      return { myHand: null, myDecision: null, canHit: false, canStay: false };
    }

    const evaluation = evaluateShanKoeMeeHand(cards);
    const decision = room.game.decisions.get(playerId) || null;
    // 8/9 is AutoShan only after Finish/Stay — Hit remains available to decline.
    const canAct = phase === 'drawing' && decision === 'pending';

    return {
      myHand: {
        cards: cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
        cardCount: cards.length,
        autoShan: evaluation.autoShan,
        natural: evaluation.natural || evaluation.autoShan,
        multiplier: evaluation.multiplier,
        powerCard: evaluation.powerCard || null,
      },
      myDecision: decision,
      canHit: canAct && cards.length === INITIAL_CARDS,
      canStay: canAct,
      canForfeit: canAct,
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
      // Never auto-lock 8/9 — Finish claims the auto-win; Hit draws a 3rd instead.
      decisions.set(playerId, 'pending');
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

    // 8/9 does not skip drawing. Players Finish to take AutoShan, or Hit to decline.
    const naturalPlayers = seatedPlayers(room)
      .filter(({ playerId }) => isAutoShan(room.game.hands.get(playerId)))
      .map(({ playerId, seatIndex }) => {
        const cards = room.game.hands.get(playerId);
        const evaluation = evaluateShanKoeMeeHand(cards);
        return {
          playerId,
          seatIndex,
          playerName: room.players.get(playerId)?.name || null,
          points: evaluation.points,
          label: evaluation.label,
          isBank: playerId === room.dealerId,
        };
      });

    return {
      broadcast: {
        event: 'game:roundStarted',
        data: {
          gameType: this.gameType,
          cardsPerPlayer: INITIAL_CARDS,
          dealerId: room.dealerId,
          phase: room.game.phase,
          naturalRound: false,
          naturalPlayers,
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
            naturalRound: false,
            naturalPlayers,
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
    // Natural 8/9 does not block Hit — drawing a 3rd card declines AutoShan.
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

    // Finish/Stay with 2-card 8/9 scores AutoShan at showdown; do not auto-convert here.
    room.game.decisions.set(playerId, 'stay');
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

  /**
   * Manual clear / forfeit — player gives up this hand without auto-win.
   * Bet (if any) is treated as lost at showdown via decision === 'forfeit'.
   */
  forfeit(room, socket) {
    const playerId = socket.id;
    if (room.game.phase !== 'drawing') {
      return { error: 'You can only clear cards during the drawing phase.' };
    }
    if (room.game.decisions.get(playerId) !== 'pending') {
      return { error: 'You already decided this round.' };
    }

    const cards = room.game.hands.get(playerId);
    if (!cards || cards.length < INITIAL_CARDS) {
      return { error: 'No hand to clear.' };
    }

    room.game.decisions.set(playerId, 'forfeit');
    const becameReady = this.maybeAdvanceToReady(room);
    const evaluation = evaluateShanKoeMeeHand(cards);

    return {
      broadcast: {
        event: 'game:playerForfeit',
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

  formatPublicHands(room, comparisons, bankEval) {
    const publicHands = [];
    const bankerId = room.dealerId;

    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = room.game.hands.get(playerId);
      if (!cards) continue;

      const evaluation = evaluateShanKoeMeeHand(cards);
      const player = room.players.get(playerId);
      const isBank = playerId === bankerId;
      const match = comparisons.find((c) => c.playerId === playerId);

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
        isBank,
        vsBank: isBank
          ? 'bank'
          : match?.winner === 'player'
            ? 'win'
            : match?.winner === 'bank'
              ? 'lose'
              : 'push',
        resultLabel: isBank
          ? evaluation.autoShan
            ? `BANK · ${evaluation.label}`
            : 'BANK'
          : match?.winner === 'player'
            ? `Beat Bank · +$${fromCents(match.payoutCents || 0).toFixed(2)}${
                match.tiebreakDetail ? ` · ${match.tiebreakDetail}` : ''
              }`
            : match?.tied
              ? 'Tie · Bank takes'
              : `Lost to Bank · -$${fromCents(match?.betCents || 0).toFixed(2)}${
                  match?.tiebreakDetail ? ` · ${match.tiebreakDetail}` : ''
                }`,
        won: !isBank && match?.winner === 'player',
        betAgainstBank: fromCents(match?.betCents || room.bets.get(playerId) || 0),
        forfeit: Boolean(match?.forfeit),
        tiebreakReason: match?.tiebreakReason || null,
        tiebreakDetail: match?.tiebreakDetail || null,
        natural: evaluation.autoShan,
        powerCard: evaluation.powerCard || null,
      });
    }

    return publicHands;
  }

  /**
   * Settle each non-bank player against the Bank individually.
   * Player win: Bank pays stake × multiplier (minus commission on winnings).
   * Bank win or tie: Bank keeps the player's stake.
   */
  settleVersusBank(room, bankCards) {
    const bankerId = room.dealerId;
    const banker = room.players.get(bankerId);
    const comparisons = [];
    let totalCommissionCents = 0;
    let bankNetCents = 0;
    let playerWins = 0;
    let bankWins = 0;

    for (const [playerId, betCents] of room.bets) {
      if (playerId === bankerId) continue;
      if (betCents <= 0) continue;

      const player = room.players.get(playerId);
      const playerCards = room.game.hands.get(playerId);
      if (!player || !playerCards) continue;

      const decision = room.game.decisions?.get(playerId);
      if (decision === 'forfeit') {
        // Bank keeps the stake; player already forfeited without a compare.
        banker.balanceCents += betCents;
        bankNetCents += betCents;
        bankWins += 1;
        comparisons.push({
          playerId,
          playerName: player.name,
          betCents,
          payoutCents: 0,
          winner: 'bank',
          tied: false,
          forfeit: true,
          multiplier: 1,
          playerPoints: null,
          playerLabel: 'Cleared',
          bankPoints: null,
          bankLabel: null,
          playerNatural: false,
          bankNatural: false,
          tiebreakReason: 'forfeit',
          tiebreakDetail: 'Player cleared hand',
        });
        continue;
      }

      const vs = comparePlayerVsBank(playerCards, bankCards);
      const mult = Math.max(1, vs.playerEval.multiplier || 1);
      let payoutCents = 0;
      let tied = vs.result === 'tie';

      if (vs.winner === 'player') {
        // Bank pays winnings = stake × multiplier; stake is returned to player.
        let winCents = betCents * mult;
        if (banker.balanceCents < winCents) {
          winCents = Math.max(0, banker.balanceCents);
        }
        const commissionCents = Math.round(winCents * COMMISSION_RATE);
        const netWinCents = winCents - commissionCents;
        banker.balanceCents -= winCents;
        player.balanceCents += betCents + netWinCents;
        totalCommissionCents += commissionCents;
        payoutCents = betCents + netWinCents;
        bankNetCents -= winCents;
        playerWins += 1;
      } else {
        // Bank keeps the stake (already deducted from player into pot).
        banker.balanceCents += betCents;
        bankNetCents += betCents;
        bankWins += 1;
      }

      comparisons.push({
        playerId,
        playerName: player.name,
        betCents,
        payoutCents,
        winner: vs.winner,
        tied,
        multiplier: mult,
        playerPoints: vs.playerEval.points,
        playerLabel: vs.playerEval.label,
        bankPoints: vs.bankEval.points,
        bankLabel: vs.bankEval.label,
        playerNatural: Boolean(vs.playerEval.autoShan),
        bankNatural: Boolean(vs.bankEval.autoShan),
        tiebreakReason: vs.explanation?.reason || null,
        tiebreakDetail: vs.explanation?.detail || null,
      });
    }

    room.totalCommissionCents += totalCommissionCents;
    const potCents = room.potCents;
    room.potCents = 0;
    room.bets.clear();

    return {
      comparisons,
      totalCommissionCents,
      bankNetCents,
      potCents,
      playerWins,
      bankWins,
      bankEval: evaluateShanKoeMeeHand(bankCards),
    };
  }

  showdown(room, socket) {
    if (socket.id !== room.dealerId) {
      return { error: 'Only the Bank can settle the showdown.' };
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

    const bankerId = room.dealerId;
    const bankCards = room.game.hands.get(bankerId);
    if (!bankCards || bankCards.length < 2) {
      return { error: 'Bank has no valid hand.' };
    }

    // Require at least one player bet vs bank.
    let hasPlayerBet = false;
    for (const [playerId, betCents] of room.bets) {
      if (playerId !== bankerId && betCents > 0) {
        hasPlayerBet = true;
        break;
      }
    }
    if (!hasPlayerBet) {
      return { error: 'Players must bet against the Bank before showdown.' };
    }

    for (const [playerId, decision] of room.game.decisions) {
      if (decision === 'pending') {
        room.game.decisions.set(playerId, 'stay');
      }
    }
    room.game.phase = 'ready';

    const settlement = this.settleVersusBank(room, bankCards);
    const previousBankerId = room.dealerId;
    const bankRoundsCompletedBefore = room.dealerRotationCount;
    const rotated = this.advanceDealerRotation(room);
    const rotation = this.bankRotationPublicState(room);

    const playerWinnerIds = settlement.comparisons
      .filter((c) => c.winner === 'player')
      .map((c) => c.playerId);

    const publicHands = this.formatPublicHands(
      room,
      settlement.comparisons,
      settlement.bankEval,
    );

    const bankerName = room.players.get(previousBankerId)?.name || 'Bank';
    const nextBanker = room.dealerId ? room.players.get(room.dealerId) : null;
    room.game.lastShowdown = {
      hands: publicHands,
      comparisons: settlement.comparisons.map((c) => ({
        ...c,
        bet: fromCents(c.betCents),
        payout: fromCents(c.payoutCents),
      })),
      winnerIds: playerWinnerIds,
      winnerName:
        playerWinnerIds.length > 0
          ? playerWinnerIds.map((id) => room.players.get(id).name).join(', ')
          : `${bankerName} (Bank)`,
      bankerId: previousBankerId,
      bankerName,
      bankLabel: settlement.bankEval.label,
      bankPoints: settlement.bankEval.points,
      playerWins: settlement.playerWins,
      bankWins: settlement.bankWins,
      versusBank: true,
      dealerRotated: rotated,
      bankRoundsCompletedBefore: bankRoundsCompletedBefore + 1,
      bankRoundsLimit: rotation.bankRoundsLimit,
      bankRoundLabel: rotated
        ? `Bank changed after Round ${rotation.bankRoundsLimit}/${rotation.bankRoundsLimit}`
        : rotation.bankRoundLabel,
      nextBankerId: room.dealerId,
      nextBankerName: nextBanker?.name || null,
    };

    this.resetRoundState(room);

    return {
      broadcast: {
        event: 'game:roundResult',
        data: {
          gameType: this.gameType,
          versusBank: true,
          bankerId: previousBankerId,
          bankerName,
          bankLabel: settlement.bankEval.label,
          bankPoints: settlement.bankEval.points,
          winnerId: playerWinnerIds[0] || previousBankerId,
          winnerIds: playerWinnerIds.length ? playerWinnerIds : [previousBankerId],
          winnerName: room.game.lastShowdown.winnerName,
          playerWins: settlement.playerWins,
          bankWins: settlement.bankWins,
          pot: fromCents(settlement.potCents),
          commission: fromCents(settlement.totalCommissionCents),
          bankNet: fromCents(settlement.bankNetCents),
          ...rotation,
          totalCommission: fromCents(room.totalCommissionCents),
          dealerRotated: rotated,
          previousDealerId: previousBankerId,
          dealerId: room.dealerId,
          nextBankerId: room.dealerId,
          nextBankerName: nextBanker?.name || null,
          hands: publicHands,
          comparisons: room.game.lastShowdown.comparisons,
        },
      },
    };
  }

  handle(action, ctx) {
    if (action === 'bet') return this.placeBet(ctx.room, ctx.socket, ctx.payload);
    if (action === 'startRound') return this.startRound(ctx.room, ctx.socket);
    if (action === 'hit' || action === 'draw') return this.hit(ctx.room, ctx.socket);
    if (action === 'stay' || action === 'stand') return this.stay(ctx.room, ctx.socket);
    if (action === 'forfeit' || action === 'clear' || action === 'fold') {
      return this.forfeit(ctx.room, ctx.socket);
    }
    if (action === 'endRound' || action === 'deal' || action === 'showdown') {
      return this.showdown(ctx.room, ctx.socket);
    }
    return super.handle(action, ctx);
  }
}

module.exports = { ShanKoeMeeEngine };
