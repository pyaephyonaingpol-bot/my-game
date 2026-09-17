import { useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import { SuitIcon } from './SuitIcon';
import { fx, unlockAudio } from '../fx';
import './Card.css';

/** Casino index: rank + suit. Mirrored at bottom-right on real decks. */
function CardCorner({ rank, suit, suitSize, corner }) {
  return (
    <span className={`card-corner card-corner-${corner}`}>
      <span className="card-rank">{rank}</span>
      <SuitIcon suit={suit} className="card-suit-icon" size={suitSize} />
    </span>
  );
}

function cornerSuitSize(size) {
  if (size === 'squeeze') return 16;
  if (size === 'modal' || size === 'hero') return 14;
  if (size === 'board' || size === 'poker') return 11;
  if (size === 'seat') return 8;
  return 11;
}

/**
 * Classic French-deck pip coordinates (% of pip field).
 * Lower-half pips are rotated 180° like real cards.
 * No overlapping stacks — each pip has its own slot.
 */
const PIP_LAYOUTS = {
  A: [{ x: 50, y: 50, large: true }],
  2: [
    { x: 50, y: 18 },
    { x: 50, y: 82, flip: true },
  ],
  3: [
    { x: 50, y: 18 },
    { x: 50, y: 50 },
    { x: 50, y: 82, flip: true },
  ],
  4: [
    { x: 30, y: 18 },
    { x: 70, y: 18 },
    { x: 30, y: 82, flip: true },
    { x: 70, y: 82, flip: true },
  ],
  5: [
    { x: 30, y: 18 },
    { x: 70, y: 18 },
    { x: 50, y: 50 },
    { x: 30, y: 82, flip: true },
    { x: 70, y: 82, flip: true },
  ],
  6: [
    { x: 30, y: 18 },
    { x: 70, y: 18 },
    { x: 30, y: 50 },
    { x: 70, y: 50 },
    { x: 30, y: 82, flip: true },
    { x: 70, y: 82, flip: true },
  ],
  7: [
    { x: 30, y: 16 },
    { x: 70, y: 16 },
    { x: 50, y: 34 },
    { x: 30, y: 50 },
    { x: 70, y: 50 },
    { x: 30, y: 84, flip: true },
    { x: 70, y: 84, flip: true },
  ],
  8: [
    { x: 30, y: 16 },
    { x: 70, y: 16 },
    { x: 50, y: 34 },
    { x: 30, y: 50 },
    { x: 70, y: 50 },
    { x: 50, y: 66, flip: true },
    { x: 30, y: 84, flip: true },
    { x: 70, y: 84, flip: true },
  ],
  9: [
    { x: 30, y: 14 },
    { x: 70, y: 14 },
    { x: 30, y: 36 },
    { x: 70, y: 36 },
    { x: 50, y: 50 },
    { x: 30, y: 64, flip: true },
    { x: 70, y: 64, flip: true },
    { x: 30, y: 86, flip: true },
    { x: 70, y: 86, flip: true },
  ],
  10: [
    { x: 30, y: 12 },
    { x: 70, y: 12 },
    { x: 50, y: 26 },
    { x: 30, y: 38 },
    { x: 70, y: 38 },
    { x: 30, y: 62, flip: true },
    { x: 70, y: 62, flip: true },
    { x: 50, y: 74, flip: true },
    { x: 30, y: 88, flip: true },
    { x: 70, y: 88, flip: true },
  ],
};

const FACE_RANKS = new Set(['J', 'Q', 'K']);

function pipIconSize(size, { large = false, dense = false } = {}) {
  if (size === 'squeeze') {
    if (large) return 56;
    return dense ? 18 : 22;
  }
  if (size === 'modal' || size === 'hero') {
    if (large) return 40;
    return dense ? 14 : 18;
  }
  if (size === 'board' || size === 'poker') {
    if (large) return 26;
    return dense ? 11 : 13;
  }
  if (size === 'seat') {
    if (large) return 14;
    return dense ? 6 : 7;
  }
  if (large) return 24;
  return dense ? 8 : 11;
}

function courtIconSize(size) {
  if (size === 'squeeze') return 28;
  if (size === 'modal') return 22;
  if (size === 'hero') return 20;
  if (size === 'board' || size === 'poker') return 16;
  if (size === 'seat') return 9;
  return 14;
}

function CardCourt({ rank, suit, size }) {
  const iconSize = courtIconSize(size);
  return (
    <span className="card-court" aria-hidden="true">
      <span className="card-court-frame">
        <SuitIcon suit={suit} className="card-court-suit" size={Math.max(8, iconSize - 4)} />
        <span className="card-court-letter">{rank}</span>
        <SuitIcon suit={suit} className="card-court-suit" size={Math.max(8, iconSize - 4)} />
      </span>
    </span>
  );
}

function CardPips({ rank, suit, size }) {
  if (FACE_RANKS.has(rank)) {
    return <CardCourt rank={rank} suit={suit} size={size} />;
  }

  const layout = PIP_LAYOUTS[rank] || PIP_LAYOUTS.A;
  const dense = layout.length >= 9;
  const iconSize = pipIconSize(size, { large: Boolean(layout[0]?.large), dense });

  return (
    <span className={`card-pips card-pips-${rank}`} aria-hidden="true">
      {layout.map((pip, i) => (
        <span
          key={`${rank}-${i}`}
          className={[
            'card-pip',
            pip.large ? 'card-pip-large' : '',
            pip.flip ? 'card-pip-flip' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ left: `${pip.x}%`, top: `${pip.y}%` }}
        >
          <SuitIcon suit={suit} className="card-pip-icon" size={iconSize} />
        </span>
      ))}
    </span>
  );
}

/**
 * Casino French-suited face:
 * - Red hearts/diamonds, black clubs/spades
 * - Rank + suit at top-left and mirrored bottom-right
 * - Classic pip layout for A–10; framed court for J/Q/K
 */
export function CardFace({ card, className = '', style, size = 'default', cornerOnly = false }) {
  if (!card || card === 'back') return null;
  const { rank, suit } = parseCard(card);
  const color = suitClass(card);
  const indexSize = cornerSuitSize(size);

  return (
    <span
      className={[
        'card-face',
        color,
        size !== 'default' ? `card-${size}` : '',
        cornerOnly ? 'card-corner-only' : '',
        FACE_RANKS.has(rank) ? 'is-court' : '',
        rank === 'A' ? 'is-ace' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      data-suit={suit}
      data-rank={rank}
      aria-label={`${rank} of ${suit}`}
    >
      <span className="card-face-inner" aria-hidden="true" />
      <CardCorner rank={rank} suit={suit} suitSize={indexSize} corner="tl" />
      <CardCorner rank={rank} suit={suit} suitSize={indexSize} corner="br" />
      {!cornerOnly && <CardPips rank={rank} suit={suit} size={size} />}
    </span>
  );
}

export function CardBack({
  className = '',
  style,
  size = 'default',
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  role,
  tabIndex,
  'aria-label': ariaLabel,
}) {
  return (
    <span
      className={[
        'card-face',
        'card-back',
        size !== 'default' ? `card-${size}` : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      role={role}
      tabIndex={tabIndex}
      aria-label={ariaLabel || 'Card back'}
      aria-hidden={onClick || onPointerDown || ariaLabel ? undefined : 'true'}
    >
      <span className="card-back-pattern" />
      <span className="card-back-emblem" aria-hidden="true" />
    </span>
  );
}

/**
 * True AssistiveTouch free-drag cover.
 * - Full freedom: no snap-back, no viewport clamp that blocks off-screen travel
 * - Reveal commits ONLY when the cover is dragged mostly off-screen
 * - Never auto-completes early on a short drag
 */
export function FloatingAssistiveToken({
  children,
  className = '',
  disabled = false,
  initial = { x: 0, y: 0 },
  /** Fraction of viewport the cover must travel before reveal commits (default ~42%). */
  offScreenRatio = 0.42,
  onDragAway,
}) {
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const posRef = useRef(initial);
  const rafRef = useRef(0);
  const pendingRef = useRef(null);
  const awayFiredRef = useRef(false);
  const lastSlideAt = useRef(0);
  const [pos, setPos] = useState(initial);
  const [dragging, setDragging] = useState(false);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const isOffScreen = (x, y) => {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const needX = vw * offScreenRatio;
    const needY = vh * offScreenRatio;
    return Math.abs(x - initial.x) >= needX || Math.abs(y - initial.y) >= needY;
  };

  const onPointerDown = (e) => {
    if (disabled) return;
    if (e.target?.closest?.('[data-reveal-hotspot]')) return;

    draggingRef.current = true;
    setDragging(true);
    unlockAudio();
    fx.slide();
    lastSlideAt.current = Date.now();
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: posRef.current.x,
      oy: posRef.current.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (e) => {
    if (!draggingRef.current) return;
    pendingRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current) return;

    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const point = pendingRef.current;
      if (!point || !draggingRef.current) return;

      // Unclamped free travel — cover can leave the screen entirely.
      const next = {
        x: startRef.current.ox + (point.x - startRef.current.x),
        y: startRef.current.oy + (point.y - startRef.current.y),
      };
      posRef.current = next;
      setPos(next);

      const now = Date.now();
      if (now - lastSlideAt.current > 140) {
        lastSlideAt.current = now;
        fx.slide();
      }

      if (!awayFiredRef.current && isOffScreen(next.x, next.y)) {
        awayFiredRef.current = true;
        fx.reveal();
        onDragAway?.();
      }
    });
  };

  const onPointerUp = (e) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    pendingRef.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    // No snap-back and no early auto-complete on release.
    // If the cover is not yet off-screen, it stays wherever the user left it.
  };

  return (
    <div
      className={`assistive-token ${dragging ? 'is-dragging' : ''} ${className}`.trim()}
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {children}
    </div>
  );
}

export function Card({
  card,
  face = 'front',
  className = '',
  size = 'default',
  style,
  cornerOnly = false,
}) {
  if (face === 'back' || card === 'back') {
    return <CardBack className={className} style={style} size={size} />;
  }
  return (
    <CardFace
      card={card}
      className={className}
      style={style}
      size={size}
      cornerOnly={cornerOnly}
    />
  );
}
