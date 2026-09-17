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

// Finish/Stay on 2-card 9 is AutoShan; Hit then 3 cards is not
{
  const { engine: e4, room: r4 } = makeRoom();
  r4.game.phase = 'drawing';
  r4.game.hands = new Map([
    ['bank', [{ rank: '9', suit: 's' }, { rank: 'K', suit: 'h' }]],
    ['p2', [{ rank: '8', suit: 'd' }, { rank: 'Q', suit: 'c' }]],
    ['p3', [{ rank: '4', suit: 'c' }, { rank: '3', suit: 'd' }]],
  ]);
  r4.game.decisions = new Map([
    ['bank', 'pending'],
    ['p2', 'pending'],
    ['p3', 'pending'],
  ]);
  r4.game.deck = [{ rank: '2', suit: 's' }];

  const bankStay = e4.stay(r4, { id: 'bank' });
  assert.ok(!bankStay.error, bankStay.error);
  assert.strictEqual(r4.game.decisions.get('bank'), 'stay');
  const { isAutoShan: autoShanFn, evaluateShanKoeMeeHand } = require('./shanKoeMeeHands');
  assert.equal(autoShanFn(r4.game.hands.get('bank')), true);
  assert.equal(evaluateShanKoeMeeHand(r4.game.hands.get('bank')).natural, true);

  const p2Hit = e4.hit(r4, { id: 'p2' });
  assert.ok(!p2Hit.error, p2Hit.error);
  assert.equal(r4.game.hands.get('p2').length, 3);
  assert.equal(autoShanFn(r4.game.hands.get('p2')), false);
  console.log('✓ Finish keeps 2-card AutoShan; Hit declines it');
}

// Strict 5 showdowns then bank rotates
{
  const { engine: e3, room: r3 } = makeRoom();
  r3.dealerId = 'bank';
  r3.dealerRotationCount = 0;
  for (let i = 0; i < 5; i += 1) {
    setHands(r3, {
      bank: [
        { rank: '5', suit: 'h' },
        { rank: '2', suit: 'd' },
      ],
      p2: [
        { rank: '9', suit: 's' },
        { rank: 'K', suit: 'c' },
      ],
      p3: [
        { rank: '4', suit: 'c' },
        { rank: '3', suit: 'd' },
      ],
    });
    r3.bets.clear();
    r3.bets.set('p2', 500);
    r3.bets.set('p3', 500);
    r3.potCents = 1000;
    const before = r3.dealerId;
    const settled = e3.showdown(r3, { id: before });
    assert.ok(!settled.error, settled.error || `showdown ${i + 1}`);
    if (i < 4) {
      assert.strictEqual(r3.dealerId, 'bank', `banker must remain through round ${i + 1}`);
      assert.strictEqual(r3.dealerRotationCount, i + 1);
      assert.strictEqual(settled.broadcast.data.dealerRotated, false);
    } else {
      assert.notStrictEqual(r3.dealerId, 'bank', 'banker rotates after 5th round');
      assert.strictEqual(r3.dealerRotationCount, 0);
      assert.strictEqual(settled.broadcast.data.dealerRotated, true);
    }
  }
  console.log('✓ SKM bank rotates after exactly 5 showdowns');
}

console.log('\nIntegration checks passed.');
