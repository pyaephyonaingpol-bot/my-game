/** Pixels per visible “line” when squeezing the top-left corner. */
export const LINE_PX = 14;

/** Lines required to fully peek one card (edge → color → suit → rank). */
export const FULL_PEEK_LINES = 4;

const REVEAL_HINTS = [
  'Lift the top-left corner',
  'Keep peeling — suit color showing',
  'Almost there — suit visible',
  'Top-left rank revealed',
];

/**
 * @param {{ x: number, y: number }} offset
 */
export function offsetToLines(offset) {
  // Top-left peel: drag left and/or up.
  const lift = Math.max(0, -offset.y);
  const slide = Math.max(0, -offset.x);
  const mode = slide > lift + 8 ? 'slide' : 'corner';
  const px = Math.max(lift, slide * 0.92);
  const lines = Math.min(FULL_PEEK_LINES, Math.floor(px / LINE_PX));
  return { lines, mode, lift, slide };
}

export function isFullyPeeked(offset) {
  return offsetToLines(offset).lines >= FULL_PEEK_LINES;
}

export function revealHint(lines) {
  if (lines <= 0) return REVEAL_HINTS[0];
  return REVEAL_HINTS[Math.min(lines, REVEAL_HINTS.length - 1)];
}

/**
 * Growing clip window from the top-left corner (or top edge for slide).
 */
export function revealClipPath(lines, mode) {
  if (lines <= 0) return 'inset(100% 100% 100% 100%)';

  if (mode === 'slide') {
    // Reveal from the left edge rightward.
    const w = Math.min(92, 4 + lines * 23);
    return `inset(0 0 0 ${100 - w}% round 8px 0 0 0)`;
  }

  // Corner: expand from top-left.
  const h = Math.min(88, 5 + lines * 21.5);
  const w = Math.min(84, 4 + lines * 20);
  return `inset(0 0 ${100 - h}% ${100 - w}% round 8px 0 0 0)`;
}

export function coverTransform(offset, mode) {
  const lift = Math.max(0, -offset.y);
  const slide = Math.max(0, -offset.x);
  const rotate =
    mode === 'slide'
      ? -Math.min(10, slide * 0.045)
      : 8 + Math.min(16, lift * 0.11) - slide * 0.035;

  return {
    transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotate}deg)`,
    origin: mode === 'slide' ? '100% 45%' : '8% 8%',
  };
}
