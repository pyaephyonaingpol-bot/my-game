const { GameEngine, toCents, fromCents, occupiedSeats, COMMISSION_RATE } = require('./GameEngine');
const { createDeck, shuffle, formatCard } = require('./cards');
const { evaluateBestPokerHand, findHoldemWinners } = require('./pokerHands');
const { TABLE_SEAT_COUNT } = require('./tableConstants');
const {
  createEmptySeatSlots,
  seatedPlayers,
  publicSeatSlots,
  seatIndexForPlayer,
  assignSeat,
  freeSeat,
} = require('./tableSeats');

const SMALL_BLIND = 5;
const BIG_BLIND = 10;
const MIN_RAISE = 10;

/**
 * Casual Texas Hold'em — hole cards + community board, fold/check/call/raise.
 */
class PokerEngine extends GameEngine {
  constructor() {
    super('Poker', {
      usesDealerRotation: true,
      usesCommission: true,
      usesPot: true,
      usesShowdown: true,
      cardsPerPlayer: 2,
      tableSeats: TABLE_SEAT_COUNT,
      holdem: true,
      smallBlind: SMALL_BLIND,
      bigBlind: BIG_BLIND,
    });
  }

  initRoom(room) {
    super.initRoom(room);
    room.seatSlots = createEmptySeatSlots();
    room.dealerId = room.hostId;
    room.dealerRotationCount = 0;
    room.totalCommissionCents = 0;
    room.potCents = 0;
    room.bets = new Map();
    room.game = {
      phase: 'waiting',
      hands: new Map(),
      board: [],
      deck: [],
      streetBetCents: 0,
      committed: new Map(),
      acted: new Set(),
      folded: new Set(),
      allIn: new Set(),
      toAct: null,
      buttonId: room.hostId,
      lastAggressor: null,
      revealed: false,
      lastShowdown: null,
      minRaiseCents: toCents(MIN_RAISE),
      burns: [],
      sbId: null,
      bbId: null,
    };
  }

  onPlayerJoin(room, playerId) {
    assignSeat(room, playerId);
    if (!room.dealerId) room.dealerId = playerId;
    if (!room.game.buttonId) room.game.buttonId = playerId;
  }

  onPlayerLeave(room, playerId) {
    freeSeat(room, playerId);
    room.game.hands.delete(playerId);
    room.game.committed.delete(playerId);
    room.game.folded.delete(playerId);
    room.game.allIn.delete(playerId);
    room.game.acted.delete(playerId);
    if (room.game.toAct === playerId) this.advanceAction(room);
    if (room.dealerId === playerId) {
      const seats = occupiedSeats(room);
      room.dealerId = seats[0] || null;
    }
  }

  publicPlayer(player, room) {
    const committed = fromCents(room.game.committed.get(player.id) || 0);
    return {
      ...super.publicPlayer(player, room),
      seatIndex: seatIndexForPlayer(room, player.id),
      isDealer: room.game.buttonId === player.id || room.dealerId === player.id,
      isTurn: room.game.toAct === player.id,
      folded: room.game.folded.has(player.id),
      allIn: room.game.allIn.has(player.id),
      streetBet: committed,
      inHand: room.game.hands.has(player.id) && !room.game.folded.has(player.id),
    };
  }

  extraPublicState(room) {
    const g = room.game;
    const phase = g.phase;
    const board = (g.board || []).map(formatCard);
    const playerHands = [];

    for (const playerId of room.seatOrder) {
      if (!room.players.has(playerId)) continue;
      const cards = g.hands.get(playerId);
      const player = room.players.get(playerId);
      const folded = g.folded.has(playerId);
      playerHands.push({
        playerId,
        playerName: player.name,
        seatIndex: seatIndexForPlayer(room, playerId),
        cardCount: cards ? cards.length : 0,
        cards: g.revealed && cards && !folded ? cards.map(formatCard) : null,
        folded,
        label: g.revealed && cards && !folded ? evaluateBestPokerHand([...cards, ...g.board]).label : null,
      });
    }

    const toActPlayer = g.toAct ? room.players.get(g.toAct) : null;

    return {
      dealerId: room.dealerId,
      buttonId: g.buttonId,
      dealerRotationCount: room.dealerRotationCount,
      dealerRotationLimit: 5,
      totalCommission: fromCents(room.totalCommissionCents),
      pot: fromCents(room.potCents),
      roundsPlayed: room.roundsPlayed,
      roundPhase: phase,
      tableSeats: TABLE_SEAT_COUNT,
      seatSlots: publicSeatSlots(room),
      revealed: g.revealed,
      board,
      streetBet: fromCents(g.streetBetCents),
      toAct: g.toAct,
      toActName: toActPlayer?.name || null,
      playerHands,
      lastShowdown: g.lastShowdown,
      blinds: { small: SMALL_BLIND, big: BIG_BLIND },
      sbId: g.sbId || null,
      bbId: g.bbId || null,
      burnCount: Array.isArray(g.burns) ? g.burns.length : 0,
      canCheck: false,
      canCall: false,
      callAmount: 0,
      minRaise: MIN_RAISE,
    };
  }

  getPrivateState(room, playerId) {
    const g = room.game;
    const cards = g.hands.get(playerId);
    const base = {
      myHand: null,
      canCheck: false,
      canCall: false,
      canRaise: false,
      canFold: false,
      callAmount: 0,
      minRaise: MIN_RAISE,
      isToAct: g.toAct === playerId,
    };

    if (!cards || g.phase === 'waiting') return base;

    const board = g.board || [];
    const evaluation =
      board.length >= 3 ? evaluateBestPokerHand([...cards, ...board]) : { label: 'Hole cards', points: null };

    const streetBet = g.streetBetCents || 0;
    const committed = g.committed.get(playerId) || 0;
    const toCall = Math.max(0, streetBet - committed);
    const isToAct = g.toAct === playerId && !g.folded.has(playerId) && !g.allIn.has(playerId);
    const player = room.players.get(playerId);

    return {
      myHand: {
        cards: cards.map(formatCard),
        label: evaluation.label,
        points: evaluation.points,
      },
      isToAct,
      canFold: isToAct,
      canCheck: isToAct && toCall === 0,
      canCall: isToAct && toCall > 0 && player.balanceCents > 0,
      canRaise: isToAct && player.balanceCents > toCall,
      callAmount: fromCents(toCall),
      minRaise: MIN_RAISE,
    };
  }

  activePlayers(room) {
    return occupiedSeats(room).filter(
      (id) => room.game.hands.has(id) && !room.game.folded.has(id),
    );
  }

  playersToAct(room) {
    return this.activePlayers(room).filter((id) => !room.game.allIn.has(id));
  }

  nextSeatAfter(room, playerId) {
    const seats = seatedPlayers(room).map((s) => s.playerId);
    if (!seats.length) return null;
    const idx = seats.indexOf(playerId);
    const start = idx >= 0 ? idx : 0;
    for (let offset = 1; offset <= seats.length; offset += 1) {
      const id = seats[(start + offset) % seats.length];
      if (
        room.game.hands.has(id) &&
        !room.game.folded.has(id) &&
        !room.game.allIn.has(id)
      ) {
        return id;
      }
    }
    return null;
  }

  postBlind(room, playerId, amount) {
    const player = room.players.get(playerId);
    if (!player) return 0;
    const cents = Math.min(player.balanceCents, toCents(amount));
    player.balanceCents -= cents;
    room.potCents += cents;
    room.game.committed.set(playerId, (room.game.committed.get(playerId) || 0) + cents);
    room.bets.set(playerId, (room.bets.get(playerId) || 0) + cents);
    if (player.balanceCents === 0) room.game.allIn.add(playerId);
    return cents;
  }

  startRound(room, socket) {
    const allowed =
      socket.id === room.dealerId ||
      socket.id === room.game.buttonId ||
      socket.id === room.hostId;
    if (!allowed) {
      return { error: 'Only the dealer button can start the hand.' };
    }
    if (occupiedSeats(room).length < 2) {
      return { error: 'Need at least 2 players to deal.' };
    }
    if (room.game.phase !== 'waiting') {
      return { error: 'A hand is already in progress.' };
    }

    const seats = seatedPlayers(room);
    const deck = shuffle(createDeck());
    const hands = new Map();
    const deliveries = [];
    let delay = 0;

    for (let round = 0; round < 2; round += 1) {
      for (const { playerId, seatIndex } of seats) {
        if (!hands.has(playerId)) hands.set(playerId, []);
        const card = deck.pop();
        hands.get(playerId).push(card);
        deliveries.push({
          playerId,
          seatIndex,
          cardIndex: round,
          card: formatCard(card),
          delayMs: delay,
        });
        delay += 140;
      }
    }

    room.game.hands = hands;
    room.game.deck = deck;
    room.game.board = [];
    room.game.phase = 'preflop';
    room.game.folded = new Set();
    room.game.allIn = new Set();
    room.game.acted = new Set();
    room.game.committed = new Map();
    room.game.revealed = false;
    room.game.lastShowdown = null;
    room.game.burns = [];
    room.potCents = 0;
    room.bets = new Map();
    room.roundsPlayed += 1;

    // Button / blinds
    const seatIds = seats.map((s) => s.playerId);
    let buttonIdx = seatIds.indexOf(room.game.buttonId);
    if (buttonIdx < 0) buttonIdx = 0;
    room.game.buttonId = seatIds[buttonIdx];
    room.dealerId = room.game.buttonId;

    const sbId = seatIds.length === 2 ? seatIds[buttonIdx] : seatIds[(buttonIdx + 1) % seatIds.length];
    const bbId = seatIds.length === 2 ? seatIds[(buttonIdx + 1) % seatIds.length] : seatIds[(buttonIdx + 2) % seatIds.length];

    this.postBlind(room, sbId, SMALL_BLIND);
    const bbPosted = this.postBlind(room, bbId, BIG_BLIND);
    room.game.sbId = sbId;
    room.game.bbId = bbId;
    room.game.streetBetCents = bbPosted || toCents(BIG_BLIND);
    room.game.minRaiseCents = toCents(MIN_RAISE);
    room.game.lastAggressor = bbId;

    // UTG acts first (after BB); heads-up: button/SB acts first preflop
    room.game.toAct =
      seatIds.length === 2
        ? sbId
        : seatIds[(buttonIdx + 3) % seatIds.length] || this.nextSeatAfter(room, bbId);
    if (!room.game.toAct || room.game.allIn.has(room.game.toAct)) {
      room.game.toAct = this.nextSeatAfter(room, bbId);
    }

    return {
      broadcast: {
        event: 'game:roundStarted',
        data: {
          gameType: this.gameType,
          phase: 'preflop',
          pot: fromCents(room.potCents),
          buttonId: room.game.buttonId,
        },
      },
      extraBroadcasts: [
        {
          event: 'game:cardsDealt',
          data: { deliveries, append: false },
        },
      ],
    };
  }

  bettingRoundComplete(room) {
    const contenders = this.playersToAct(room);
    if (contenders.length === 0) return true;
    const street = room.game.streetBetCents || 0;
    for (const id of contenders) {
      const committed = room.game.committed.get(id) || 0;
      if (committed < street) return false;
      if (!room.game.acted.has(id)) return false;
    }
    return true;
  }

  onlyOneContender(room) {
    return this.activePlayers(room).length <= 1;
  }

  resetStreet(room) {
    room.game.committed = new Map();
    room.game.acted = new Set();
    room.game.streetBetCents = 0;
    room.game.lastAggressor = null;
    room.game.minRaiseCents = toCents(MIN_RAISE);
  }

  dealBoard(room, count) {
    if (!Array.isArray(room.game.burns)) room.game.burns = [];
    if (room.game.deck.length) {
      room.game.burns.push(room.game.deck.pop());
    }
    const cards = [];
    for (let i = 0; i < count; i += 1) {
      if (!room.game.deck.length) break;
      cards.push(room.game.deck.pop());
    }
    room.game.board.push(...cards);
    return cards.map(formatCard);
  }

  firstToActPostFlop(room) {
    const seats = seatedPlayers(room).map((s) => s.playerId);
    const buttonIdx = seats.indexOf(room.game.buttonId);
    const start = buttonIdx >= 0 ? buttonIdx : 0;
    for (let offset = 1; offset <= seats.length; offset += 1) {
      const id = seats[(start + offset) % seats.length];
      if (
        room.game.hands.has(id) &&
        !room.game.folded.has(id) &&
        !room.game.allIn.has(id)
      ) {
        return id;
      }
    }
    return null;
  }

  advanceStreet(room) {
    this.resetStreet(room);
    const phase = room.game.phase;
    let dealt = [];

    if (phase === 'preflop') {
      room.game.phase = 'flop';
      dealt = this.dealBoard(room, 3);
    } else if (phase === 'flop') {
      room.game.phase = 'turn';
      dealt = this.dealBoard(room, 1);
    } else if (phase === 'turn') {
      room.game.phase = 'river';
      dealt = this.dealBoard(room, 1);
    } else if (phase === 'river') {
      return this.showdown(room);
    }

    room.game.toAct = this.firstToActPostFlop(room);
    if (!room.game.toAct || this.playersToAct(room).length <= 1) {
      // Everyone all-in — run out remaining board
      return this.runoutAndShowdown(room);
    }

    return {
      broadcast: {
        event: 'game:streetDealt',
        data: {
          gameType: this.gameType,
          phase: room.game.phase,
          board: room.game.board.map(formatCard),
          dealt,
          pot: fromCents(room.potCents),
        },
      },
    };
  }

  runoutAndShowdown(room) {
    if (room.game.board.length === 0) this.dealBoard(room, 3);
    if (room.game.board.length === 3) this.dealBoard(room, 1);
    if (room.game.board.length === 4) this.dealBoard(room, 1);
    room.game.phase = 'river';
    return this.showdown(room);
  }

  advanceAction(room) {
    if (this.onlyOneContender(room)) {
      return this.awardToLastPlayer(room);
    }
    if (this.bettingRoundComplete(room)) {
      return this.advanceStreet(room);
    }
    const next = this.nextSeatAfter(room, room.game.toAct);
    room.game.toAct = next;
    if (!next) return this.advanceStreet(room);
    return { broadcast: { event: 'game:actionSeat', data: { toAct: next } } };
  }

  awardToLastPlayer(room) {
    const [winnerId] = this.activePlayers(room);
    const pot = room.potCents;
    const commission = Math.round(pot * COMMISSION_RATE);
    const net = pot - commission;
    if (winnerId) {
      room.players.get(winnerId).balanceCents += net;
    }
    room.totalCommissionCents += commission;
    room.potCents = 0;
    room.game.phase = 'waiting';
    room.game.toAct = null;
    room.game.revealed = true;
    room.game.lastShowdown = {
      winnerIds: winnerId ? [winnerId] : [],
      pot: fromCents(pot),
      board: room.game.board.map(formatCard),
      foldWin: true,
    };
    this.rotateButton(room);

    return {
      broadcast: {
        event: 'game:roundResult',
        data: {
          gameType: this.gameType,
          winnerIds: winnerId ? [winnerId] : [],
          pot: fromCents(net),
          foldWin: true,
        },
      },
    };
  }

  showdown(room) {
    room.game.phase = 'showdown';
    room.game.revealed = true;
    room.game.toAct = null;

    const contenders = this.activePlayers(room).map((playerId) => ({
      playerId,
      playerName: room.players.get(playerId).name,
      cards: [...room.game.hands.get(playerId), ...room.game.board],
    }));

    const winners = findHoldemWinners(contenders);
    const pot = room.potCents;
    const commission = Math.round(pot * COMMISSION_RATE);
    const net = pot - commission;
    const share = winners.length ? Math.floor(net / winners.length) : 0;

    for (const w of winners) {
      room.players.get(w.playerId).balanceCents += share;
    }
    room.totalCommissionCents += commission;
    room.potCents = 0;

    room.game.lastShowdown = {
      winnerIds: winners.map((w) => w.playerId),
      pot: fromCents(pot),
      board: room.game.board.map(formatCard),
      hands: contenders.map((c) => ({
        playerId: c.playerId,
        label: evaluateBestPokerHand(c.cards).label,
        won: winners.some((w) => w.playerId === c.playerId),
      })),
    };

    room.game.phase = 'waiting';
    this.rotateButton(room);

    return {
      broadcast: {
        event: 'game:roundResult',
        data: {
          gameType: this.gameType,
          winnerIds: winners.map((w) => w.playerId),
          pot: fromCents(share * winners.length),
          board: room.game.board.map(formatCard),
          hands: room.game.lastShowdown.hands,
        },
      },
    };
  }

  rotateButton(room) {
    const seats = seatedPlayers(room).map((s) => s.playerId);
    if (!seats.length) return;
    const idx = seats.indexOf(room.game.buttonId);
    const next = seats[(idx + 1) % seats.length];
    room.game.buttonId = next;
    room.dealerId = next;
    room.dealerRotationCount = (room.dealerRotationCount + 1) % 5;
  }

  putChips(room, playerId, amountCents) {
    const player = room.players.get(playerId);
    const pay = Math.min(player.balanceCents, amountCents);
    player.balanceCents -= pay;
    room.potCents += pay;
    room.game.committed.set(playerId, (room.game.committed.get(playerId) || 0) + pay);
    room.bets.set(playerId, (room.bets.get(playerId) || 0) + pay);
    if (player.balanceCents === 0) room.game.allIn.add(playerId);
    return pay;
  }

  requireToAct(room, socket) {
    if (!['preflop', 'flop', 'turn', 'river'].includes(room.game.phase)) {
      return { error: 'No betting round in progress.' };
    }
    if (socket.id !== room.game.toAct) {
      return { error: 'Wait for your turn to act.' };
    }
    if (room.game.folded.has(socket.id)) {
      return { error: 'You already folded.' };
    }
    return null;
  }

  fold(room, socket) {
    const err = this.requireToAct(room, socket);
    if (err) return err;
    room.game.folded.add(socket.id);
    room.game.acted.add(socket.id);
    const result = this.advanceAction(room);
    return this.mergeActionResult(socket.id, 'fold', 0, result, room);
  }

  check(room, socket) {
    const err = this.requireToAct(room, socket);
    if (err) return err;
    const committed = room.game.committed.get(socket.id) || 0;
    if (committed < room.game.streetBetCents) {
      return { error: 'Cannot check — you must call or fold.' };
    }
    room.game.acted.add(socket.id);
    const result = this.advanceAction(room);
    return this.mergeActionResult(socket.id, 'check', 0, result, room);
  }

  call(room, socket) {
    const err = this.requireToAct(room, socket);
    if (err) return err;
    const committed = room.game.committed.get(socket.id) || 0;
    const toCall = Math.max(0, room.game.streetBetCents - committed);
    if (toCall <= 0) {
      return this.check(room, socket);
    }
    const paid = this.putChips(room, socket.id, toCall);
    room.game.acted.add(socket.id);
    const result = this.advanceAction(room);
    return this.mergeActionResult(socket.id, 'call', fromCents(paid), result, room);
  }

  raise(room, socket, payload = {}) {
    const err = this.requireToAct(room, socket);
    if (err) return err;
    const raiseBy = toCents(payload.amount) || toCents(MIN_RAISE);
    if (raiseBy < room.game.minRaiseCents) {
      return { error: `Minimum raise is $${fromCents(room.game.minRaiseCents)}.` };
    }
    const committed = room.game.committed.get(socket.id) || 0;
    const toCall = Math.max(0, room.game.streetBetCents - committed);
    const total = toCall + raiseBy;
    const paid = this.putChips(room, socket.id, total);
    const newCommitted = room.game.committed.get(socket.id) || 0;
    room.game.streetBetCents = Math.max(room.game.streetBetCents, newCommitted);
    room.game.minRaiseCents = raiseBy;
    room.game.lastAggressor = socket.id;
    room.game.acted = new Set([socket.id]);
    for (const id of room.game.allIn) room.game.acted.add(id);
    for (const id of room.game.folded) room.game.acted.add(id);

    const result = this.advanceAction(room);
    return this.mergeActionResult(socket.id, 'raise', fromCents(paid), result, room);
  }

  mergeActionResult(playerId, action, amount, result, room) {
    const extras = [];
    if (result?.broadcast) {
      extras.push({ event: result.broadcast.event, data: result.broadcast.data });
    }
    if (result?.extraBroadcasts) extras.push(...result.extraBroadcasts);

    const seatIndex = seatIndexForPlayer(room, playerId);
    if (amount > 0) {
      extras.unshift({
        event: 'game:betPlaced',
        data: {
          gameType: 'Poker',
          playerId,
          amount,
          seatIndex,
          pot: fromCents(room.potCents),
        },
      });
    }

    return {
      broadcast: {
        event: 'game:playerActed',
        data: {
          playerId,
          action,
          amount,
          pot: fromCents(room.potCents),
          toAct: room.game.toAct,
          phase: room.game.phase,
        },
      },
      extraBroadcasts: extras,
    };
  }

  handle(action, ctx) {
    const { room, socket, payload } = ctx;
    if (action === 'startRound' || action === 'deal') return this.startRound(room, socket);
    if (action === 'fold') return this.fold(room, socket);
    if (action === 'check') return this.check(room, socket);
    if (action === 'call') return this.call(room, socket);
    if (action === 'raise' || action === 'bet') {
      if (action === 'bet' && ['preflop', 'flop', 'turn', 'river'].includes(room.game.phase)) {
        return this.raise(room, socket, payload);
      }
      if (action === 'raise') return this.raise(room, socket, payload);
    }
    if (action === 'showdown' || action === 'endRound') {
      if (room.game.phase === 'waiting') return { error: 'No hand to showdown.' };
      return this.showdown(room);
    }
    return super.handle(action);
  }
}

module.exports = { PokerEngine, SMALL_BLIND, BIG_BLIND };
