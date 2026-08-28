/** Pixels per visible “line” when squeezing a corner. */
export const LINE_PX = 16;

/** Lines required to fully peek one card. */
export const FULL_PEEK_LINES = 4;

/**
 * @param {{ x: number, y: number }} offset
 */
export function offsetToLines(offset) {
  const lift = Math.max(0, -offset.y);
  const slide = Math.max(0, offset.x);
  const mode = slide > lift + 6 ? 'slide' : 'corner';
  const px = Math.max(lift, slide);
  const lines = Math.min(FULL_PEEK_LINES, Math.floor(px / LINE_PX));
  return { lines, mode, lift, slide };
}

export function isFullyPeeked(offset) {
  return offsetToLines(offset).lines >= FULL_PEEK_LINES;
}

/**
 * Growing clip window from the bottom-right (corner) or left edge (slide).
 */
export function revealClipPath(lines, mode) {
  if (lines <= 0) return 'inset(100% 100% 100% 100%)';
  if (mode === 'slide') {
    const w = Math.min(90, 5 + lines * 22);
    return `inset(0 ${100 - w}% 0 0)`;
  }
  const h = Math.min(86, 4 + lines * 21);
  const w = Math.min(80, 3 + lines * 19);
  return `inset(${100 - h}% ${100 - w}% 0 0)`;
}

export function coverTransform(offset, mode) {
  const lift = Math.max(0, -offset.y);
  const slide = Math.max(0, offset.x);
  const rotate =
    mode === 'slide'
      ? Math.min(8, slide * 0.04)
      : -6 - Math.min(14, lift * 0.1) + slide * 0.03;
  return {
    transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotate}deg)`,
    origin: mode === 'slide' ? '0% 50%' : '94% 96%',
  };
}
