/**
 * Smoke checks for SKM stacked peek + Finish gating (2-card 8/9 is not timer auto-win).
 * Run: node client/src/components/peekUtils.smoke.test.js
 */
import assert from 'node:assert/strict';
import { isAutoRevealed, shouldStartFinishTimer, SKM_FINISH_SECONDS } from './peekUtils.js';

assert.equal(isAutoRevealed(0, 2), false);
assert.equal(isAutoRevealed(1, 2), false);
assert.equal(SKM_FINISH_SECONDS, 20);

assert.equal(shouldStartFinishTimer({ fullyPeeked: false, cardCount: 2, decision: 'pending' }), false);
assert.equal(shouldStartFinishTimer({ fullyPeeked: true, cardCount: 2, decision: 'hit' }), false);
assert.equal(
  shouldStartFinishTimer({ fullyPeeked: true, cardCount: 2, decision: 'pending' }),
  false,
  '2-card 8/9 auto-win requires pressing Finish',
);
assert.equal(shouldStartFinishTimer({ fullyPeeked: true, cardCount: 3, decision: 'hit' }), true);
assert.equal(shouldStartFinishTimer({ fullyPeeked: true, cardCount: 2, decision: 'stay' }), false);

console.log('peekUtils.smoke.test.js: ok');
