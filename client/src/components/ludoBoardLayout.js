/**
 * 15×15 Ludo board cell map.
 * Main track cells 0–51 map to {r,c}. Home stretches & yards are separate.
 */

/** Clockwise main path starting at Red entry (bottom of north-bound center lane). */
export const MAIN_PATH = [
  // Red start going up the left-center column from bottom-left arm
  { r: 13, c: 6 }, { r: 12, c: 6 }, { r: 11, c: 6 }, { r: 10, c: 6 }, { r: 9, c: 6 },
  { r: 8, c: 5 }, { r: 8, c: 4 }, { r: 8, c: 3 }, { r: 8, c: 2 }, { r: 8, c: 1 }, { r: 8, c: 0 },
  { r: 7, c: 0 },
  { r: 6, c: 0 }, { r: 6, c: 1 }, { r: 6, c: 2 }, { r: 6, c: 3 }, { r: 6, c: 4 }, { r: 6, c: 5 },
  // Green start going right
  { r: 5, c: 6 }, { r: 4, c: 6 }, { r: 3, c: 6 }, { r: 2, c: 6 }, { r: 1, c: 6 }, { r: 0, c: 6 },
  { r: 0, c: 7 },
  { r: 0, c: 8 }, { r: 1, c: 8 }, { r: 2, c: 8 }, { r: 3, c: 8 }, { r: 4, c: 8 }, { r: 5, c: 8 },
  // Yellow start going down
  { r: 6, c: 9 }, { r: 6, c: 10 }, { r: 6, c: 11 }, { r: 6, c: 12 }, { r: 6, c: 13 }, { r: 6, c: 14 },
  { r: 7, c: 14 },
  { r: 8, c: 14 }, { r: 8, c: 13 }, { r: 8, c: 12 }, { r: 8, c: 11 }, { r: 8, c: 10 }, { r: 8, c: 9 },
  // Blue start going left
  { r: 9, c: 8 }, { r: 10, c: 8 }, { r: 11, c: 8 }, { r: 12, c: 8 }, { r: 13, c: 8 }, { r: 14, c: 8 },
  { r: 14, c: 7 },
  { r: 14, c: 6 }, { r: 13, c: 6 },
];

// Fix: path should be exactly 52 cells. Rebuild carefully.
// Red entry at (13,6), travel north to (8,6), then west around green yard, etc.

export const MAIN_PATH_52 = (() => {
  const cells = [];
  // From red start (6,13) in 0-index col,row — use row,col
  // Path: up center-left from red
  for (let r = 13; r >= 9; r -= 1) cells.push({ r, c: 6 });
  // left into bottom of green? Actually after (9,6) go to (8,5)..(8,0)
  for (let c = 5; c >= 0; c -= 1) cells.push({ r: 8, c });
  cells.push({ r: 7, c: 0 });
  for (let c = 0; c <= 5; c += 1) cells.push({ r: 6, c });
  // up green side
  for (let r = 5; r >= 0; r -= 1) cells.push({ r, c: 6 });
  cells.push({ r: 0, c: 7 });
  for (let r = 0; r <= 5; r += 1) cells.push({ r, c: 8 });
  // right yellow
  for (let c = 9; c <= 14; c += 1) cells.push({ r: 6, c });
  cells.push({ r: 7, c: 14 });
  for (let c = 14; c >= 9; c -= 1) cells.push({ r: 8, c });
  // down blue
  for (let r = 9; r <= 14; r += 1) cells.push({ r, c: 8 });
  cells.push({ r: 14, c: 7 });
  for (let r = 14; r >= 14; r -= 1) cells.push({ r, c: 6 }); // (14,6)
  // continue to just before red start: (13,6) is start — last cells before wrap
  // After (14,6) we need cells up to index 51. Count so far:
  // 5 (13..9,c6) + 6 (8,5..0) + 1 (7,0) + 6 (6,0..5) + 6 (5..0,c6) + 1 (0,7) + 6 (0..5,c8)
  // + 6 (6,9..14) + 1 (7,14) + 6 (8,14..9) + 6 (9..14,c8) + 1 (14,7) + 1 (14,6) = 52
  return cells;
})();

export const HOME_PATH = {
  red: [
    { r: 13, c: 7 },
    { r: 12, c: 7 },
    { r: 11, c: 7 },
    { r: 10, c: 7 },
    { r: 9, c: 7 },
  ],
  green: [
    { r: 7, c: 1 },
    { r: 7, c: 2 },
    { r: 7, c: 3 },
    { r: 7, c: 4 },
    { r: 7, c: 5 },
  ],
  yellow: [
    { r: 1, c: 7 },
    { r: 2, c: 7 },
    { r: 3, c: 7 },
    { r: 4, c: 7 },
    { r: 5, c: 7 },
  ],
  blue: [
    { r: 7, c: 13 },
    { r: 7, c: 12 },
    { r: 7, c: 11 },
    { r: 7, c: 10 },
    { r: 7, c: 9 },
  ],
};

export const YARD_SLOTS = {
  red: [
    { r: 10, c: 1 },
    { r: 10, c: 3 },
    { r: 12, c: 1 },
    { r: 12, c: 3 },
  ],
  green: [
    { r: 1, c: 1 },
    { r: 1, c: 3 },
    { r: 3, c: 1 },
    { r: 3, c: 3 },
  ],
  yellow: [
    { r: 1, c: 10 },
    { r: 1, c: 12 },
    { r: 3, c: 10 },
    { r: 3, c: 12 },
  ],
  blue: [
    { r: 10, c: 10 },
    { r: 10, c: 12 },
    { r: 12, c: 10 },
    { r: 12, c: 12 },
  ],
};

export const COLOR_HEX = {
  red: '#e11d48',
  green: '#16a34a',
  yellow: '#ca8a04',
  blue: '#2563eb',
};

export function tokenGridPos(token) {
  if (!token) return null;
  if (token.zone === 'yard' || token.pathIndex === -1) {
    return YARD_SLOTS[token.color]?.[token.index] || null;
  }
  if (token.finished || token.pathIndex === 99) {
    return { r: 7, c: 7 }; // center home
  }
  if (token.zone === 'home' && token.homeIndex != null) {
    return HOME_PATH[token.color]?.[token.homeIndex] || null;
  }
  if (token.cell != null && MAIN_PATH_52[token.cell]) {
    return MAIN_PATH_52[token.cell];
  }
  if (token.pathIndex >= 0 && token.pathIndex < 52) {
    // pathIndex is relative; cell field should be set by server
    return null;
  }
  return null;
}

export const SAFE_CELLS = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
