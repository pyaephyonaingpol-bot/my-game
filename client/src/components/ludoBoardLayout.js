/**
 * 15×15 Ludo board geometry — main loop, homes, yards, safe cells.
 */

export const MAIN_PATH_52 = (() => {
  const cells = [];
  for (let r = 13; r >= 9; r -= 1) cells.push({ r, c: 6 });
  for (let c = 5; c >= 0; c -= 1) cells.push({ r: 8, c });
  cells.push({ r: 7, c: 0 });
  for (let c = 0; c <= 5; c += 1) cells.push({ r: 6, c });
  for (let r = 5; r >= 0; r -= 1) cells.push({ r, c: 6 });
  cells.push({ r: 0, c: 7 });
  for (let r = 0; r <= 5; r += 1) cells.push({ r, c: 8 });
  for (let c = 9; c <= 14; c += 1) cells.push({ r: 6, c });
  cells.push({ r: 7, c: 14 });
  for (let c = 14; c >= 9; c -= 1) cells.push({ r: 8, c });
  for (let r = 9; r <= 14; r += 1) cells.push({ r, c: 8 });
  cells.push({ r: 14, c: 7 });
  cells.push({ r: 14, c: 6 });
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
    { r: 11, c: 2 },
    { r: 11, c: 4 },
    { r: 13, c: 2 },
    { r: 13, c: 4 },
  ],
  green: [
    { r: 2, c: 2 },
    { r: 2, c: 4 },
    { r: 4, c: 2 },
    { r: 4, c: 4 },
  ],
  yellow: [
    { r: 2, c: 11 },
    { r: 2, c: 13 },
    { r: 4, c: 11 },
    { r: 4, c: 13 },
  ],
  blue: [
    { r: 11, c: 11 },
    { r: 11, c: 13 },
    { r: 13, c: 11 },
    { r: 13, c: 13 },
  ],
};

/** Classic saturated table colors */
export const COLOR_HEX = {
  red: '#e11d48',
  green: '#16a34a',
  yellow: '#eab308',
  blue: '#2563eb',
};

export const COLOR_SOFT = {
  red: '#fda4af',
  green: '#86efac',
  yellow: '#fde047',
  blue: '#93c5fd',
};

export const SAFE_CELLS = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

export function homeColorAt(r, c) {
  for (const [color, path] of Object.entries(HOME_PATH)) {
    if (path.some((p) => p.r === r && p.c === c)) return color;
  }
  return null;
}

export function tokenGridPos(token) {
  if (!token) return null;
  if (token.zone === 'yard' || token.pathIndex === -1) {
    return YARD_SLOTS[token.color]?.[token.index] || null;
  }
  if (token.finished || token.pathIndex === 99) {
    // Park finished tokens slightly offset in center by color
    const park = {
      red: { r: 7.55, c: 7 },
      green: { r: 7, c: 6.45 },
      yellow: { r: 6.45, c: 7 },
      blue: { r: 7, c: 7.55 },
    };
    return park[token.color] || { r: 7, c: 7 };
  }
  if (token.zone === 'home' && token.homeIndex != null) {
    return HOME_PATH[token.color]?.[token.homeIndex] || null;
  }
  if (token.cell != null && MAIN_PATH_52[token.cell]) {
    return MAIN_PATH_52[token.cell];
  }
  return null;
}

/** Pixel/grid center for a cell (supports fractional yard slots). */
export function cellToPercent(pos) {
  if (!pos) return null;
  return {
    left: `${((pos.c + 0.5) / 15) * 100}%`,
    top: `${((pos.r + 0.5) / 15) * 100}%`,
  };
}

/** Group key so tokens on the same square can be fanned apart. */
export function cellStackKey(pos) {
  if (!pos) return '';
  return `${Math.round(pos.r * 2) / 2}:${Math.round(pos.c * 2) / 2}`;
}

/** Offset tokens that share a cell so each one stays tappable. */
export function stackOffset(index, count) {
  if (count <= 1 || index < 0) return { dr: 0, dc: 0 };
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
  const radius = count === 2 ? 0.2 : 0.24;
  return {
    dr: Math.sin(angle) * radius,
    dc: Math.cos(angle) * radius,
  };
}

/**
 * Build intermediate display positions for animating a move.
 * from/to are pathIndex values (-1 yard, 0..56, 99 finished).
 */
export function buildMoveSteps(color, from, to, tokenIndex = 0) {
  const steps = [];
  const start = from == null ? -1 : from;
  const endRaw = to === 99 ? 57 : to;

  if (start === -1) {
    steps.push(YARD_SLOTS[color]?.[tokenIndex]);
    const end = typeof endRaw === 'number' ? endRaw : 0;
    for (let p = 0; p <= Math.min(end, 57); p += 1) {
      steps.push(posForProgress(color, p, tokenIndex));
    }
    return steps.filter(Boolean);
  }

  if (typeof endRaw !== 'number' || endRaw < start) {
    steps.push(posForProgress(color, start, tokenIndex));
    steps.push(posForProgress(color, endRaw, tokenIndex));
    return steps.filter(Boolean);
  }

  for (let p = start; p <= endRaw; p += 1) {
    steps.push(posForProgress(color, p, tokenIndex));
  }
  return steps.filter(Boolean);
}

export const START_MAIN_INDEX = { red: 0, green: 13, yellow: 26, blue: 39 };

export function startColorAtMainIndex(mainIdx) {
  if (mainIdx === 0) return 'red';
  if (mainIdx === 13) return 'green';
  if (mainIdx === 26) return 'yellow';
  if (mainIdx === 39) return 'blue';
  return null;
}

/** Which color owns this 13-cell stretch of the shared 52-loop. */
export function laneColorAtMainIndex(mainIdx) {
  if (mainIdx == null || mainIdx < 0) return null;
  const i = ((mainIdx % 52) + 52) % 52;
  if (i < 13) return 'red';
  if (i < 26) return 'green';
  if (i < 39) return 'yellow';
  return 'blue';
}

/** Travel direction on the main loop from this cell to the next. */
export function arrowDirAtMainIndex(mainIdx) {
  const a = MAIN_PATH_52[mainIdx];
  const b = MAIN_PATH_52[(mainIdx + 1) % 52];
  if (!a || !b) return null;
  const dr = b.r - a.r;
  const dc = b.c - a.c;
  if (Math.abs(dr) >= Math.abs(dc)) return dr < 0 ? 'up' : 'down';
  return dc < 0 ? 'left' : 'right';
}

export function posForProgress(color, progress, tokenIndex = 0) {
  if (progress == null || progress < 0) return YARD_SLOTS[color]?.[tokenIndex];
  if (progress >= 57) return tokenGridPos({ color, finished: true, pathIndex: 99 });
  if (progress >= 52) return HOME_PATH[color]?.[progress - 52];
  const abs = ((START_MAIN_INDEX[color] || 0) + progress) % 52;
  return MAIN_PATH_52[abs];
}
