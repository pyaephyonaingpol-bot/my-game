const assert = require('assert');
const { evaluateBestPokerHand, findHoldemWinners } = require('./pokerHands');
const { legalMoves, createTokens, YARD, FINISHED } = require('./ludoPaths');
const { PokerEngine } = require('./poker');
const { LudoEngine } = require('./ludo');

function card(rank, suit) {
  return { rank, suit };
}

// --- Hold'em best-of-7 ---
{
  const hole = [card('A', '♠'), card('K', '♠')];
  const board = [card('Q', '♠'), card('J', '♠'), card('10', '♠'), card('2', '♥'), card('3', '♦')];
  const ev = evaluateBestPokerHand([...hole, ...board]);
  assert.strictEqual(ev.category, 8);
  assert.match(ev.label, /Royal|Straight flush/i);
  console.log('✓ Hold\'em best-of-7 detects royal/straight flush');
}

{
  const winners = findHoldemWinners([
    {
      playerId: 'a',
      cards: [card('A', '♥'), card('A', '♦'), card('K', '♣'), card('2', '♠'), card('3', '♥'), card('4', '♦'), card('5', '♣')],
    },
    {
      playerId: 'b',
      cards: [card('K', '♥'), card('K', '♦'), card('Q', '♣'), card('2', '♠'), card('3', '♥'), card('4', '♦'), card('5', '♣')],
    },
  ]);
  assert.strictEqual(winners.length, 1);
  assert.strictEqual(winners[0].playerId, 'a');
  console.log('✓ Hold\'em winners prefer higher pair');
}

{
  const ev = evaluateBestPokerHand([
    card('2', '♥'),
    card('5', '♦'),
    card('9', '♣'),
    card('J', '♣'),
    card('A', '♠'),
  ]);
  assert.strictEqual(ev.category, 0);
  assert.strictEqual(ev.label, 'High card (A)');
  console.log('✓ High-card label uses the highest rank');
}

// --- Poker engine smoke ---
{
  const engine = new PokerEngine();
  const room = {
    id: 't1',
    hostId: 'p1',
    seatOrder: ['p1', 'p2'],
    players: new Map(),
    roundsPlayed: 0,
  };
  room.players.set('p1', engine.createPlayer('p1', 'A'));
  room.players.set('p2', engine.createPlayer('p2', 'B'));
  engine.initRoom(room);
  engine.onPlayerJoin(room, 'p1');
  engine.onPlayerJoin(room, 'p2');
  room.dealerId = 'p1';
  room.game.buttonId = 'p1';

  const started = engine.startRound(room, { id: 'p1' });
  assert.ok(!started.error, started.error);
  assert.strictEqual(room.game.phase, 'preflop');
  assert.strictEqual(room.game.hands.get('p1').length, 2);
  assert.ok(room.potCents > 0);

  const sb = engine.check(room, { id: room.game.toAct });
  assert.ok(sb.error, 'Heads-up SB must call the big blind, not check');

  const toAct = room.game.toAct;
  const fold = engine.fold(room, { id: toAct });
  assert.ok(!fold.error, fold.error);
  console.log('✓ Poker Hold\'em start + fold advances');
}

{
  const engine = new PokerEngine();
  const room = {
    id: 't-burn',
    hostId: 'p1',
    seatOrder: ['p1', 'p2'],
    players: new Map(),
    roundsPlayed: 0,
  };
  room.players.set('p1', engine.createPlayer('p1', 'A'));
  room.players.set('p2', engine.createPlayer('p2', 'B'));
  engine.initRoom(room);
  engine.onPlayerJoin(room, 'p1');
  engine.onPlayerJoin(room, 'p2');
  room.dealerId = 'p1';
  room.game.buttonId = 'p1';
  engine.startRound(room, { id: 'p1' });
  const sbId = room.game.toAct;
  engine.call(room, { id: sbId });
  const bbId = room.game.toAct;
  engine.check(room, { id: bbId });
  assert.strictEqual(room.game.phase, 'flop');
  assert.strictEqual(room.game.board.length, 3);
  assert.strictEqual(room.game.burns.length, 1);
  assert.strictEqual(room.game.deck.length, 52 - 4 - 1 - 3);
  console.log('✓ Casino flop burns one card then deals three');
}

// --- Ludo legal moves / capture path ---
{
  const tokens = createTokens('red');
  assert.strictEqual(legalMoves(tokens, 'red', 5).length, 0);
  const leave = legalMoves(tokens, 'red', 6);
  assert.strictEqual(leave.length, 4);
  assert.strictEqual(leave[0].to, 0);

  tokens[0].pathIndex = 50;
  const nearHome = legalMoves([tokens[0]], 'red', 3);
  assert.ok(nearHome.some((m) => m.to === 53));

  tokens[0].pathIndex = 55;
  const exact = legalMoves([tokens[0]], 'red', 2);
  assert.ok(exact.some((m) => m.to === FINISHED || m.finished));
  const overshoot = legalMoves([tokens[0]], 'red', 3);
  assert.strictEqual(overshoot.length, 0);
  console.log('✓ Ludo yard exit, home stretch, exact finish');
}

{
  const engine = new LudoEngine();
  const room = {
    id: 'l1',
    hostId: 'p1',
    seatOrder: ['p1', 'p2'],
    players: new Map(),
    roundsPlayed: 0,
    maxPlayers: 4,
  };
  room.players.set('p1', engine.createPlayer('p1', 'Red'));
  room.players.set('p2', engine.createPlayer('p2', 'Green'));
  engine.initRoom(room);
  engine.onPlayerJoin(room, 'p1');
  engine.onPlayerJoin(room, 'p2');
  room.game.turnPlayerId = 'p1';

  // Force a 6 by stubbing Math.random
  const original = Math.random;
  Math.random = () => 0.99;
  const rolled = engine.roll(room, { id: 'p1' });
  Math.random = original;
  assert.ok(!rolled.error, rolled.error);
  assert.strictEqual(room.game.lastRoll, 6);
  assert.ok(room.game.pendingRoll === 6 || room.game.tokensByPlayer.get('p1').some((t) => t.pathIndex !== YARD));
  console.log('✓ Ludo engine roll on 6 leaves yard / pending move');
}

console.log('\nMulti-game poker/ludo checks passed.');

// --- SKM 5-rounds-per-banker ---
{
  const { ShanKoeMeeEngine } = require('./shanKoeMee');
  const engine = new ShanKoeMeeEngine();
  const room = {
    id: 'bank5',
    hostId: 'b1',
    seatOrder: ['b1', 'p2'],
    players: new Map(),
    roundsPlayed: 0,
    bets: new Map(),
    potCents: 0,
    totalCommissionCents: 0,
  };
  room.players.set('b1', engine.createPlayer('b1', 'Bank'));
  room.players.set('p2', engine.createPlayer('p2', 'P2'));
  engine.initRoom(room);
  engine.onPlayerJoin(room, 'b1');
  engine.onPlayerJoin(room, 'p2');
  room.dealerId = 'b1';
  assert.strictEqual(room.dealerRotationCount, 0);

  for (let i = 0; i < 4; i += 1) {
    const rotated = engine.advanceDealerRotation(room);
    assert.strictEqual(rotated, false);
    assert.strictEqual(room.dealerId, 'b1');
  }
  const rotated = engine.advanceDealerRotation(room);
  assert.strictEqual(rotated, true);
  assert.notStrictEqual(room.dealerId, 'b1');
  assert.strictEqual(room.dealerRotationCount, 0);
  const pub = engine.bankRotationPublicState(room);
  assert.strictEqual(pub.bankRoundsLimit, 5);
  console.log('✓ SKM bank rotates strictly after 5 completed rounds');
}
