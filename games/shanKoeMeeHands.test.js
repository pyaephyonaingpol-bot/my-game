const assert = require('assert');
const {
  evaluateShanKoeMeeHand,
  compareShanKoeMeeHands,
  comparePlayerVsBank,
  isAutoShan,
  shanKoeMeePoints,
  SUIT_STRENGTH,
} = require('./shanKoeMeeHands');

function card(rank, suit) {
  return { rank, suit, code: `${rank}${suit}` };
}

function test(name, fn) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('pip points wrap at 10', () => {
  assert.strictEqual(shanKoeMeePoints([card('9', 's'), card('9', 'h')]), 8);
  assert.strictEqual(shanKoeMeePoints([card('A', 's'), card('8', 'h')]), 9);
  assert.strictEqual(shanKoeMeePoints([card('K', 's'), card('7', 'h')]), 7);
});

test('Natural 8/9 is AutoShan on exactly 2 cards', () => {
  assert.strictEqual(isAutoShan([card('9', 's'), card('K', 'h')]), true); // 9
  assert.strictEqual(isAutoShan([card('8', 'd'), card('Q', 'c')]), true); // 8
  assert.strictEqual(isAutoShan([card('7', 's'), card('A', 'h')]), true); // 7+1=8
  assert.strictEqual(isAutoShan([card('5', 's'), card('2', 'h')]), false);
  assert.strictEqual(isAutoShan([card('9', 's'), card('K', 'h'), card('2', 'd')]), false);
});

test('AutoShan evaluation is natural category 4 with ×5', () => {
  const e = evaluateShanKoeMeeHand([card('9', 's'), card('10', 'h')]);
  assert.strictEqual(e.autoShan, true);
  assert.strictEqual(e.natural, true);
  assert.strictEqual(e.points, 9);
  assert.strictEqual(e.category, 4);
  assert.strictEqual(e.multiplier, 5);
  assert.match(e.label, /Natural 9|Koe Mee/);
});

test('Suit power ♠ > ♥ > ♦ > ♣ breaks matching points', () => {
  // Same ranks/kickers — only the point card suit differs.
  const spade = evaluateShanKoeMeeHand([card('9', 's'), card('2', 'c')]);
  const heart = evaluateShanKoeMeeHand([card('9', 'h'), card('2', 'c')]);
  assert.strictEqual(spade.points, heart.points);
  assert.ok(compareShanKoeMeeHands(spade, heart) > 0);

  const diamond = evaluateShanKoeMeeHand([card('8', 'd'), card('3', 's')]);
  const club = evaluateShanKoeMeeHand([card('8', 'c'), card('3', 's')]);
  assert.ok(compareShanKoeMeeHands(diamond, club) > 0);

  assert.ok(SUIT_STRENGTH.s > SUIT_STRENGTH.h);
  assert.ok(SUIT_STRENGTH.h > SUIT_STRENGTH.d);
  assert.ok(SUIT_STRENGTH.d > SUIT_STRENGTH.c);
});

test('comparePlayerVsBank reports suitPower explanation', () => {
  const vs = comparePlayerVsBank(
    [card('9', 's'), card('2', 'c')],
    [card('9', 'h'), card('2', 'c')],
  );
  assert.strictEqual(vs.winner, 'player');
  assert.strictEqual(vs.explanation.reason, 'suitPower');
  assert.match(vs.explanation.detail, /Spade/);
});

test('AutoShan beats same points with 3 cards', () => {
  const natural = evaluateShanKoeMeeHand([card('9', 'c'), card('10', 'd')]);
  const drawn = evaluateShanKoeMeeHand([card('4', 's'), card('5', 'h'), card('K', 'd')]); // 9 pts 3 cards
  assert.strictEqual(natural.points, 9);
  assert.strictEqual(drawn.points, 9);
  assert.ok(compareShanKoeMeeHands(natural, drawn) > 0);
});

test('Exact identical hands tie to bank', () => {
  const hand = [card('5', 's'), card('3', 'h')];
  const vs = comparePlayerVsBank(hand, hand);
  assert.strictEqual(vs.result, 'tie');
  assert.strictEqual(vs.winner, 'bank');
});

if (!process.exitCode) {
  console.log('\nAll Shan Koe Mee hand tests passed.');
}
