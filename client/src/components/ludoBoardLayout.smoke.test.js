/**
 * Color-path geometry checks for Ludo board movement.
 * Run: node client/src/components/ludoBoardLayout.smoke.test.js
 */
import assert from 'node:assert/strict';
import {
  MAIN_PATH_52,
  YARD_SLOTS,
  buildMoveSteps,
  posForProgress,
  startColorAtMainIndex,
  laneColorAtMainIndex,
  arrowDirAtMainIndex,
  cellStackKey,
  stackOffset,
} from './ludoBoardLayout.js';

assert.equal(startColorAtMainIndex(0), 'red');
assert.equal(startColorAtMainIndex(13), 'green');
assert.equal(startColorAtMainIndex(26), 'yellow');
assert.equal(startColorAtMainIndex(39), 'blue');

const redStart = posForProgress('red', 0, 0);
assert.deepEqual(redStart, MAIN_PATH_52[0]);
const greenStart = posForProgress('green', 0, 0);
assert.deepEqual(greenStart, MAIN_PATH_52[13]);
const yellowStart = posForProgress('yellow', 0, 0);
assert.deepEqual(yellowStart, MAIN_PATH_52[26]);
const blueStart = posForProgress('blue', 0, 0);
assert.deepEqual(blueStart, MAIN_PATH_52[39]);

const redSteps = buildMoveSteps('red', 0, 3, 0);
assert.equal(redSteps.length, 4);
assert.deepEqual(redSteps[0], MAIN_PATH_52[0]);
assert.deepEqual(redSteps[3], MAIN_PATH_52[3]);

const greenSteps = buildMoveSteps('green', 0, 2, 0);
assert.deepEqual(greenSteps[0], MAIN_PATH_52[13]);
assert.deepEqual(greenSteps[2], MAIN_PATH_52[15]);

assert.equal(laneColorAtMainIndex(0), 'red');
assert.equal(laneColorAtMainIndex(12), 'red');
assert.equal(laneColorAtMainIndex(13), 'green');
assert.equal(laneColorAtMainIndex(25), 'green');
assert.equal(laneColorAtMainIndex(26), 'yellow');
assert.equal(laneColorAtMainIndex(38), 'yellow');
assert.equal(laneColorAtMainIndex(39), 'blue');
assert.equal(laneColorAtMainIndex(51), 'blue');

assert.equal(laneColorAtMainIndex(-1), null);
assert.equal(arrowDirAtMainIndex(0), 'up');
assert.equal(arrowDirAtMainIndex(13), 'right');
assert.equal(arrowDirAtMainIndex(26), 'down');
assert.equal(arrowDirAtMainIndex(39), 'left');

const blueHomeSteps = buildMoveSteps('blue', 51, 53, 0);
assert.deepEqual(blueHomeSteps[0], MAIN_PATH_52[(39 + 51) % 52]);
assert.ok(blueHomeSteps[blueHomeSteps.length - 1]);

assert.equal(cellStackKey({ r: 8, c: 6 }), cellStackKey({ r: 8, c: 6 }));
assert.notEqual(cellStackKey({ r: 8, c: 6 }), cellStackKey({ r: 7, c: 6 }));
const a = stackOffset(0, 2);
const b = stackOffset(1, 2);
assert.ok(Math.hypot(a.dr - b.dr, a.dc - b.dc) > 0.3);
assert.deepEqual(stackOffset(0, 1), { dr: 0, dc: 0 });

for (const slots of Object.values(YARD_SLOTS)) {
  for (const pos of slots) {
    assert.ok(pos.r <= 5 || pos.r >= 9, `yard row on path ${pos.r}`);
    assert.ok(pos.c <= 5 || pos.c >= 9, `yard col on path ${pos.c}`);
    assert.ok(!MAIN_PATH_52.some((p) => p.r === pos.r && p.c === pos.c));
  }
}

console.log('ludoBoardLayout.smoke.test.js: ok');
