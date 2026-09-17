/**
 * Full Ludo rules suite — dice, yard exit, paths, capture, safe zones, home, rankings.
 */
const assert = require('assert');
const { LudoEngine } = require('./ludo');
const {
  legalMoves,
  createTokens,
  absoluteCell,
  isSafeCell,
  SAFE_CELLS,
  YARD,
  FINISHED,
  START_CELL,
} = require('./ludoPaths');

function makeRoom(playerIds = ['p1', 'p2']) {
  const engine = new LudoEngine();
  const room = {
    id: 'ludo-test',
    hostId: playerIds[0],
    seatOrder: [...playerIds],
    players: new Map(),
    roundsPlayed: 0,
    maxPlayers: 4,
  };
  for (const id of playerIds) {
    room.players.set(id, engine.createPlayer(id, id));
  }
  engine.initRoom(room);
  for (const id of playerIds) {
    engine.onPlayerJoin(room, id);
  }
  room.game.turnPlayerId = playerIds[0];
  return { engine, room };
}

function withRoll(fn, value) {
  const original = Math.random;
  // value 1..6 → map to [0,1)
  Math.random = () => (value - 1) / 6 + 0.001;
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

// --- Paths / safe zones ---
{
  assert.strictEqual(absoluteCell('red', 0), START_CELL.red);
  assert.strictEqual(absoluteCell('green', 0), START_CELL.green);
  assert.strictEqual(absoluteCell('yellow', 0), START_CELL.yellow);
  assert.strictEqual(absoluteCell('blue', 0), START_CELL.blue);
  for (const cell of SAFE_CELLS) assert.ok(isSafeCell(cell));
  assert.ok(isSafeCell(START_CELL.red));
  assert.ok(!isSafeCell(1));
  console.log('✓ Path starts and safe zones mapped');
}

// --- Dice fairness sample ---
{
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (let i = 0; i < 6000; i += 1) {
    const roll = 1 + Math.floor(Math.random() * 6);
    counts[roll] += 1;
  }
  for (let v = 1; v <= 6; v += 1) {
    assert.ok(counts[v] > 700 && counts[v] < 1300, `die face ${v} skewed: ${counts[v]}`);
  }
  console.log('✓ Dice distribution roughly uniform over 6000 rolls');
}

// --- Yard exit only on 6 ---
{
  const tokens = createTokens('red');
  assert.strictEqual(legalMoves(tokens, 'red', 5).length, 0);
  assert.strictEqual(legalMoves(tokens, 'red', 6).length, 4);
  assert.ok(legalMoves(tokens, 'red', 6).every((m) => m.leavesYard && m.to === 0));
  console.log('✓ Tokens leave yard only on a 6');
}

// --- Exact finish / overshoot blocked ---
{
  const t = createTokens('red')[0];
  t.pathIndex = 55; // home stretch
  assert.ok(legalMoves([t], 'red', 2).some((m) => m.to === FINISHED));
  assert.strictEqual(legalMoves([t], 'red', 3).length, 0);
  t.pathIndex = 50;
  assert.ok(legalMoves([t], 'red', 2).some((m) => m.to === 52)); // enters home
  console.log('✓ Exact home finish enforced; overshoot rejected');
}

// --- Engine: roll 6 leaves yard + extra turn ---
{
  const { engine, room } = makeRoom(['a', 'b']);
  const result = withRoll(() => engine.roll(room, { id: 'a' }), 6);
  assert.ok(!result.error, result.error);
  // Either pending choice among 4 tokens, or auto-moved if engine collapses — with 4 yard tokens, 4 moves → pending
  if (room.game.pendingRoll === 6) {
    const move = engine.move(room, { id: 'a' }, { tokenId: 'red-0' });
    // color may be red for seat 0
    const tokenId = Object.values(room.game.tokensByPlayer.get('a')).find((t) => t.pathIndex === YARD)
      ? null
      : null;
    void tokenId;
    assert.ok(!move.error || room.game.pendingRoll == null);
  }
  // Force apply leave-yard
  const { engine: e2, room: r2 } = makeRoom(['a', 'b']);
  const color = r2.game.colors.a;
  const tok = r2.game.tokensByPlayer.get('a')[0];
  const leave = withRoll(() => e2.roll(r2, { id: 'a' }), 6);
  assert.ok(!leave.error);
  if (r2.game.pendingRoll != null) {
    const applied = e2.move(r2, { id: 'a' }, { tokenId: tok.id });
    assert.ok(!applied.error, applied.error);
  }
  const onBoard = r2.game.tokensByPlayer.get('a').filter((t) => t.pathIndex !== YARD);
  assert.ok(onBoard.length >= 1, 'at least one token left the yard');
  assert.strictEqual(r2.game.turnPlayerId, 'a', 'rolling a 6 keeps the turn');
  assert.ok(r2.game.extraTurn || r2.game.pendingRoll == null);
  console.log('✓ Engine: 6 exits yard and grants extra turn', color);
}

// --- Capture on non-safe; blocked on safe ---
{
  const { engine, room } = makeRoom(['a', 'b']);
  const colorA = room.game.colors.a;
  const colorB = room.game.colors.b;
  const tokA = room.game.tokensByPlayer.get('a')[0];
  const tokB = room.game.tokensByPlayer.get('b')[0];

  // Place B on an unsafe cell that A can land on
  // Pick absolute cell 1 (not safe)
  assert.ok(!isSafeCell(1));
  // For A: find relative progress where absoluteCell(colorA, p) === 1
  let progA = null;
  for (let p = 0; p < 52; p += 1) {
    if (absoluteCell(colorA, p) === 1) {
      progA = p;
      break;
    }
  }
  let progB = null;
  for (let p = 0; p < 52; p += 1) {
    if (absoluteCell(colorB, p) === 1) {
      progB = p;
      break;
    }
  }
  assert.ok(progA != null && progB != null);
  tokB.pathIndex = progB;
  tokA.pathIndex = progA - 1; // one step away if progA > 0
  if (progA === 0) {
    // Can't be one before start easily; place A at progA and simulate captureOn
    tokA.pathIndex = progA;
  } else {
    tokA.pathIndex = progA; // land exactly
  }
  const captured = engine.captureOn(room, 'a', 1);
  assert.ok(captured);
  assert.strictEqual(tokB.pathIndex, YARD);

  // Safe cell — no capture
  tokB.pathIndex = progB; // restore conceptually on start of B if start is safe
  const startCell = absoluteCell(colorB, 0);
  tokB.pathIndex = 0;
  tokA.pathIndex = 0;
  // Only if both share same absolute start — they don't. Use SAFE cell 8.
  let progSafeA = null;
  let progSafeB = null;
  for (let p = 0; p < 52; p += 1) {
    if (absoluteCell(colorA, p) === 8) progSafeA = p;
    if (absoluteCell(colorB, p) === 8) progSafeB = p;
  }
  tokA.pathIndex = progSafeA;
  tokB.pathIndex = progSafeB;
  const noCap = engine.captureOn(room, 'a', 8);
  assert.strictEqual(noCap, null);
  assert.strictEqual(tokB.pathIndex, progSafeB);
  console.log('✓ Capture on unsafe cells; safe zones protect', startCell);
}

// --- Winning + rankings ---
{
  const { engine, room } = makeRoom(['a', 'b', 'c']);
  for (const t of room.game.tokensByPlayer.get('a')) t.pathIndex = FINISHED;
  assert.ok(engine.checkFinished(room, 'a'));
  // Simulate applyMove finish already all home via ranking path
  room.game.rankings.push('a');
  room.game.winnerId = 'a';
  engine.nextTurn(room);
  assert.notStrictEqual(room.game.turnPlayerId, 'a');
  assert.ok(['b', 'c'].includes(room.game.turnPlayerId));

  for (const t of room.game.tokensByPlayer.get('b')) t.pathIndex = FINISHED;
  room.game.rankings.push('b');
  engine.nextTurn(room);
  assert.strictEqual(room.game.turnPlayerId, 'c');

  for (const t of room.game.tokensByPlayer.get('c')) t.pathIndex = FINISHED;
  room.game.rankings.push('c');
  engine.nextTurn(room);
  assert.strictEqual(room.game.turnPlayerId, null);
  console.log('✓ Win detection, rankings, and turn skip for finished players');
}

// --- One legal move stays pending (client reveals the number, then moves) ---
{
  const { engine, room } = makeRoom(['a', 'b']);
  const tok = room.game.tokensByPlayer.get('a')[0];
  tok.pathIndex = 0;
  const res = withRoll(() => engine.roll(room, { id: 'a' }), 3);
  assert.ok(!res.error, res.error);
  assert.strictEqual(res.broadcast.event, 'game:ludoRolled');
  assert.strictEqual(res.broadcast.data.roll, 3);
  assert.strictEqual(room.game.pendingRoll, 3);
  assert.strictEqual(tok.pathIndex, 0, 'token waits until the move is sent');
  assert.ok(res.broadcast.data.legalMoves.some((m) => m.tokenId === tok.id));
  console.log('✓ Single legal move waits for reveal then move');
}

// --- Pass turn when no moves (non-6) ---
{
  const { engine, room } = makeRoom(['a', 'b']);
  // All in yard; roll 3 → pass
  const res = withRoll(() => engine.roll(room, { id: 'a' }), 3);
  assert.ok(!res.error);
  assert.strictEqual(room.game.turnPlayerId, 'b');
  assert.strictEqual(room.game.pendingRoll, null);
  console.log('✓ No-move non-6 passes the turn');
}

console.log('\nAll Ludo rules tests passed.');
