/**
 * Color-path geometry checks for Ludo board movement.
 * Run: node client/src/components/ludoBoardLayout.smoke.test.js
 */
import assert from 'node:assert/strict';
import {
  MAIN_PATH_52,
  buildMoveSteps,
  posForProgress,
  startColorAtMainIndex,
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

console.log('ludoBoardLayout.smoke.test.js: ok');
