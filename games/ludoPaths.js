/**
 * Classic Ludo board geometry (logical indices).
 *
 * Main loop: 52 cells (0–51).
 * Each color starts at a fixed entry cell and has a 5-cell home stretch + finish.
 * Yard tokens use pathIndex = -1.
 * Finished tokens use pathIndex = 99.
 */

const COLORS = ['red', 'green', 'yellow', 'blue'];

/** Main-track entry cell for each color (clockwise). */
const START_CELL = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/** Cell just before entering that color's home stretch. */
const HOME_ENTRY = {
  red: 50,
  green: 11,
  yellow: 24,
  blue: 37,
};

/** Safe cells on the main track (starts + classic star squares). */
const SAFE_CELLS = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const MAIN_LENGTH = 52;
const HOME_LENGTH = 5; // indices 0..4 on home stretch; 5 = finished
const FINISHED = 99;
const YARD = -1;

function colorForSeat(seatIndex) {
  return COLORS[((seatIndex % 4) + 4) % 4];
}

function isSafeCell(cell) {
  return SAFE_CELLS.has(cell);
}

/**
 * Convert a token's progress steps (0 = on start) into a board coordinate.
 * progress: 0..51 on main (relative), then home 0..4, then finished.
 */
function absoluteCell(color, progress) {
  if (progress < 0) return null;
  if (progress >= MAIN_LENGTH) return null; // home stretch handled separately
  const start = START_CELL[color];
  return (start + progress) % MAIN_LENGTH;
}

/**
 * Steps from leaving yard to finishing = 52 main + 5 home = 57 (exact).
 * Token state:
 *   { yard: true } | { progress: 0..56 } where 0..51 main, 52..56 home, 57 done
 * We store: pathIndex = YARD | 0..56 | FINISHED where 0 = start cell.
 */
function tokenPublic(token, color) {
  if (token.pathIndex === YARD) {
    return { pathIndex: YARD, zone: 'yard', cell: null, homeIndex: null, finished: false };
  }
  if (token.pathIndex === FINISHED || token.pathIndex >= 57) {
    return { pathIndex: FINISHED, zone: 'home', cell: null, homeIndex: 5, finished: true };
  }
  if (token.pathIndex >= MAIN_LENGTH) {
    return {
      pathIndex: token.pathIndex,
      zone: 'home',
      cell: null,
      homeIndex: token.pathIndex - MAIN_LENGTH,
      finished: false,
    };
  }
  return {
    pathIndex: token.pathIndex,
    zone: 'main',
    cell: absoluteCell(color, token.pathIndex),
    homeIndex: null,
    finished: false,
  };
}

function createTokens(color) {
  return [0, 1, 2, 3].map((i) => ({
    id: `${color}-${i}`,
    color,
    index: i,
    pathIndex: YARD,
  }));
}

/**
 * After a roll, list legal moves for a player's tokens.
 * Returns [{ tokenId, from, to, captureId?, leavesYard?, finished? }]
 */
function legalMoves(tokens, color, roll) {
  const moves = [];
  for (const token of tokens) {
    if (token.pathIndex === FINISHED || token.pathIndex >= 57) continue;

    // Leave yard only on 6
    if (token.pathIndex === YARD) {
      if (roll === 6) {
        moves.push({
          tokenId: token.id,
          from: YARD,
          to: 0,
          leavesYard: true,
        });
      }
      continue;
    }

    const next = token.pathIndex + roll;

    // Must finish exactly (home stretch is pathIndex 52..56, finish at 57)
    if (next > 57) continue;

    if (next === 57) {
      moves.push({
        tokenId: token.id,
        from: token.pathIndex,
        to: FINISHED,
        finished: true,
      });
      continue;
    }

    moves.push({
      tokenId: token.id,
      from: token.pathIndex,
      to: next,
    });
  }
  return moves;
}

/** Board cell for capture checks (main track only). */
function tokenMainCell(token, color) {
  if (token.pathIndex < 0 || token.pathIndex >= MAIN_LENGTH) return null;
  return absoluteCell(color, token.pathIndex);
}

module.exports = {
  COLORS,
  START_CELL,
  HOME_ENTRY,
  SAFE_CELLS,
  MAIN_LENGTH,
  HOME_LENGTH,
  FINISHED,
  YARD,
  colorForSeat,
  isSafeCell,
  absoluteCell,
  tokenPublic,
  createTokens,
  legalMoves,
  tokenMainCell,
};
