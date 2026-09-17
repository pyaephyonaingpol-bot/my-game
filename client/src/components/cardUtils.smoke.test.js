/**
 * Casino card parsing — every French-suited rank/suit.
 * Run: node client/src/components/cardUtils.smoke.test.js
 */
import assert from 'node:assert/strict';
import { parseCard, suitClass } from './cardUtils.js';

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const PIP_COUNTS = {
  A: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  J: 'court',
  Q: 'court',
  K: 'court',
};

let n = 0;
for (const suit of SUITS) {
  for (const rank of RANKS) {
    const text = `${rank}${suit}`;
    const parsed = parseCard(text);
    assert.equal(parsed.rank, rank, text);
    assert.equal(parsed.suit, suit, text);
    const color = suitClass(text);
    if (suit === '♥' || suit === '♦') assert.equal(color, 'red', text);
    else assert.equal(color, 'black', text);
    assert.ok(PIP_COUNTS[rank] != null);
    n += 1;
  }
}
assert.equal(n, 52);
assert.equal(parseCard('10♠').rank, '10');
assert.equal(suitClass('A♥'), 'red');
assert.equal(suitClass('K♣'), 'black');

console.log('cardUtils.smoke.test.js: ok');
