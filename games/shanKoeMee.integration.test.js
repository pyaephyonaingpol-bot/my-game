/**
 * Integration smoke: suit-power settlement + natural round via engine API.
 */
const assert = require('assert');
const { ShanKoeMeeEngine } = require('./shanKoeMee');
const { comparePlayerVsBank } = require('./shanKoeMeeHands');

function makeRoom() {
  const engine = new ShanKoeMeeEngine();
  const room = {
    id: 'itest',
    name: 'Test',
    gameType: 'Shan Koe Mee',
    dealerId: null,
    players: new Map(),
    seatOrder: [],
    bets: new Map(),
    potCents: 0,
    totalCommissionCents: 0,
    dealerRotationCount: 0,
    dealerRotationLimit: 5,
    maxPlayers: 5,
    game: {},
    engine,
  };
  engine.initRoom(room);
  for (const id of ['bank', 'p2', 'p3']) {
    const p = engine.createPlayer(id, id === 'bank' ? 'Banker' : id);
    p.balanceCents = 100000;
    room.players.set(id, p);
    room.seatOrder.push(id);
    engine.onPlayerJoin(room, id);
  }
  room.dealerId = 'bank';
  return { engine, room };
}

function setHands(room, map) {
  room.game.hands = new Map();
  room.game.decisions = new Map();
  for (const [id, cards] of Object.entries(map)) {
    room.game.hands.set(id, cards);
    room.game.decisions.set(id, 'stay');
  }
  room.game.phase = 'ready';
  room.game.deck = [];
  room.game.revealed = false;
}

const { engine, room } = makeRoom();

// Suit power: player 9♠+2♣ beats bank 9♥+2♦
setHands(room, {
  bank: [
    { rank: '9', suit: 'h' },
    { rank: '2', suit: 'd' },
  ],
  p2: [
    { rank: '9', suit: 's' },
    { rank: '2', suit: 'c' },
  ],
  p3: [
    { rank: '5', suit: 'c' },
    { rank: '3', suit: 'd' },
  ],
});

room.bets.set('p2', 1000);
room.bets.set('p3', 1000);
room.potCents = 2000;

const vs = comparePlayerVsBank(room.game.hands.get('p2'), room.game.hands.get('bank'));
assert.strictEqual(vs.winner, 'player');
assert.strictEqual(vs.explanation.reason, 'suitPower');

const result = engine.showdown(room, { id: 'bank' });
assert.ok(!result.error, result.error);
const p2 = result.broadcast.data.hands.find((h) => h.playerId === 'p2');
assert.strictEqual(p2.vsBank, 'win');
assert.ok(p2.tiebreakDetail.includes('Spade') || p2.resultLabel.includes('Spade'));
console.log('✓ suit-power settlement', p2.tiebreakDetail || p2.resultLabel);

// Natural cannot hit
const { engine: e2, room: r2 } = makeRoom();
r2.game.phase = 'drawing';
r2.game.hands = new Map([
  ['bank', [{ rank: '9', suit: 's' }, { rank: 'K', suit: 'h' }]],
  ['p2', [{ rank: '4', suit: 'c' }, { rank: '3', suit: 'd' }]],
]);
r2.game.decisions = new Map([
  ['bank', 'autoshan'],
  ['p2', 'pending'],
]);
r2.game.deck = [{ rank: '2', suit: 's' }];
// 8/9 is no longer auto-locked — Hit remains a manual player choice.
r2.game.decisions.set('bank', 'pending');
const hitNatural = e2.hit(r2, { id: 'bank' });
assert.ok(!hitNatural.error, hitNatural.error || 'natural may hit manually');
console.log('✓ natural 8/9 can manually hit');

console.log('\nIntegration checks passed.');
