/** One visible “line” on a squeezed corner (~8% of card height). */
export const LINE_PX = 14;

/** Lines needed before the card counts as fully peeked. */
export const FULL_PEEK_LINES = 4;

export const REVEAL_LABELS = [
  'Hidden',
  '1 line — edge hint',
  '2 lines — suit color',
  '3 lines — suit symbol',
  '4 lines — full card',
];

/**
 * @typedef {'corner' | 'slide'} SqueezeMode
 */

/**
 * Map drag offset to how many card lines are exposed.
 * Corner lift (negative Y) and side slide (positive X) both count.
 *
 * @param {{ x: number, y: number }} offset
 * @returns {{ lines: number, mode: SqueezeMode, liftPx: number, slidePx: number }}
 */
export function offsetToLines(offset) {
  const liftPx = Math.max(0, -offset.y);
  const slidePx = Math.max(0, offset.x);
  const mode = slidePx > liftPx + 4 ? 'slide' : 'corner';
  const dominantPx = Math.max(liftPx, slidePx);
  const lines = Math.min(FULL_PEEK_LINES, Math.floor(dominantPx / LINE_PX));
  return { lines, mode, liftPx, slidePx };
}

/**
 * Bottom-right corner clip that grows with each revealed line.
 * At 1 line only a hairline sliver of the rank edge shows through.
 *
 * @param {number} lines
 * @param {'corner' | 'slide'} mode
 */
export function revealClipPath(lines, mode) {
  if (lines <= 0) return 'inset(100% 100% 100% 100%)';

  if (mode === 'slide') {
    const widthPct = Math.min(92, 6 + lines * 22);
    return `inset(0 ${100 - widthPct}% 0 0)`;
  }

  const heightPct = Math.min(88, 4 + lines * 21);
  const widthPct = Math.min(82, 3 + lines * 19);
  return `inset(${100 - heightPct}% ${100 - widthPct}% 0 0)`;
}

/**
 * Cover transform for a tactile squeeze — pivot from bottom-right corner.
 *
 * @param {{ x: number, y: number }} offset
 * @param {'corner' | 'slide'} mode
 */
export function coverTransform(offset, mode) {
  const lift = Math.max(0, -offset.y);
  const slide = Math.max(0, offset.x);
  const rotate =
    mode === 'slide'
      ? Math.min(10, slide * 0.05)
      : -8 - Math.min(16, lift * 0.12) + slide * 0.04;

  return {
    transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotate}deg)`,
    origin: mode === 'slide' ? '0% 50%' : '92% 96%',
  };
}

export function isFullyPeeked(offset) {
  return offsetToLines(offset).lines >= FULL_PEEK_LINES;
}
