import { useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import { SuitIcon } from './SuitIcon';
import './Card.css';

/** Rank + suit stacked at top-left only — never mirrored on the bottom-right. */
function CardCorner({ rank, suit, suitSize }) {
  return (
    <span className="card-corner card-corner-tl">
      <span className="card-rank">{rank}</span>
      <SuitIcon suit={suit} className="card-suit-icon" size={suitSize} />
    </span>
  );
}

function cornerSuitSize(size) {
  if (size === 'squeeze') return 18;
  if (size === 'modal') return 16;
  if (size === 'seat') return 9;
  return 12;
}

/**
 * Classic French-deck pip coordinates (percent of pip field).
 * Bottom-half pips are flipped 180° like real cards.
 * Ace uses one large center pip; face cards use a large court glyph.
 */
const PIP_LAYOUTS = {
  A: [{ x: 50, y: 50, large: true }],
  2: [
    { x: 50, y: 16 },
    { x: 50, y: 84, flip: true },
  ],
  3: [
    { x: 50, y: 16 },
    { x: 50, y: 50 },
    { x: 50, y: 84, flip: true },
  ],
  4: [
    { x: 28, y: 16 },
    { x: 72, y: 16 },
    { x: 28, y: 84, flip: true },
    { x: 72, y: 84, flip: true },
  ],
  5: [
    { x: 28, y: 16 },
    { x: 72, y: 16 },
    { x: 50, y: 50 },
    { x: 28, y: 84, flip: true },
    { x: 72, y: 84, flip: true },
  ],
  6: [
    { x: 28, y: 16 },
    { x: 72, y: 16 },
    { x: 28, y: 50 },
    { x: 72, y: 50 },
    { x: 28, y: 84, flip: true },
    { x: 72, y: 84, flip: true },
  ],
  7: [
    { x: 28, y: 16 },
    { x: 72, y: 16 },
    { x: 50, y: 33 },
    { x: 28, y: 50 },
    { x: 72, y: 50 },
    { x: 28, y: 84, flip: true },
    { x: 72, y: 84, flip: true },
  ],
  8: [
    { x: 28, y: 16 },
    { x: 72, y: 16 },
    { x: 50, y: 33 },
    { x: 28, y: 50 },
    { x: 72, y: 50 },
    { x: 50, y: 67, flip: true },
    { x: 28, y: 84, flip: true },
    { x: 72, y: 84, flip: true },
  ],
  9: [
    { x: 28, y: 14 },
    { x: 72, y: 14 },
    { x: 28, y: 36 },
    { x: 72, y: 36 },
    { x: 50, y: 50 },
    { x: 28, y: 64, flip: true },
    { x: 72, y: 64, flip: true },
    { x: 28, y: 86, flip: true },
    { x: 72, y: 86, flip: true },
  ],
  10: [
    { x: 28, y: 12 },
    { x: 72, y: 12 },
    { x: 50, y: 24 },
    { x: 28, y: 36 },
    { x: 72, y: 36 },
    { x: 28, y: 64, flip: true },
    { x: 72, y: 64, flip: true },
    { x: 50, y: 76, flip: true },
    { x: 28, y: 88, flip: true },
    { x: 72, y: 88, flip: true },
  ],
};

const FACE_RANKS = new Set(['J', 'Q', 'K']);

function pipIconSize(size, { large = false, dense = false } = {}) {
  if (size === 'squeeze') {
    if (large) return 64;
    return dense ? 20 : 26;
  }
  if (size === 'modal') {
    if (large) return 48;
    return dense ? 15 : 20;
  }
  if (size === 'seat') {
    if (large) return 16;
    return dense ? 6 : 8;
  }
  if (large) return 28;
  return dense ? 9 : 12;
}

function CardPips({ rank, suit, size }) {
  if (FACE_RANKS.has(rank)) {
    const iconSize = pipIconSize(size, { large: true });
    return (
      <span className="card-pips card-pips-face" aria-hidden="true">
        <span className="card-pip card-pip-large" style={{ left: '50%', top: '50%' }}>
          <span className="card-face-glyph">{rank}</span>
          <SuitIcon suit={suit} className="card-pip-icon" size={iconSize} />
        </span>
      </span>
    );
  }

  const layout = PIP_LAYOUTS[rank] || PIP_LAYOUTS.A;
  const dense = layout.length >= 9;
  const iconSize = pipIconSize(size, { large: layout[0]?.large, dense });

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
 * Standard playing-card face:
 * - Red hearts/diamonds, black clubs/spades
 * - Rank + suit only in the top-left corner (no bottom-right indices)
 * - Classic pip layout in the center matching the card value
 */
export function CardFace({ card, className = '', style, size = 'default', cornerOnly = false }) {
  if (!card || card === 'back') return null;
  const { rank, suit } = parseCard(card);
  const color = suitClass(card);

  return (
    <span
      className={[
        'card-face',
        color,
        size !== 'default' ? `card-${size}` : '',
        cornerOnly ? 'card-corner-only' : '',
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
      <CardCorner rank={rank} suit={suit} suitSize={cornerSuitSize(size)} />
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

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

/**
 * AssistiveTouch free-drag token.
 * Moves smoothly anywhere on screen. Optional onDragAway when pulled far from origin.
 */
export function FloatingAssistiveToken({
  children,
  className = '',
  disabled = false,
  initial = { x: 0, y: 0 },
  dragAwayThreshold = 72,
  onDragAway,
}) {
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const posRef = useRef(initial);
  const rafRef = useRef(0);
  const pendingRef = useRef(null);
  const awayFiredRef = useRef(false);
  const [pos, setPos] = useState(initial);
  const [dragging, setDragging] = useState(false);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const onPointerDown = (e) => {
    if (disabled) return;
    if (e.target?.closest?.('[data-reveal-hotspot]')) return;

    draggingRef.current = true;
    setDragging(true);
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

      const next = {
        x: startRef.current.ox + (point.x - startRef.current.x),
        y: startRef.current.oy + (point.y - startRef.current.y),
      };
      const margin = 40;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      next.x = clamp(next.x, -vw / 2 + margin, vw / 2 - margin);
      next.y = clamp(next.y, -vh / 2 + margin, vh / 2 - margin);
      posRef.current = next;
      setPos(next);

      const dist = Math.hypot(next.x - initial.x, next.y - initial.y);
      if (!awayFiredRef.current && dist >= dragAwayThreshold) {
        awayFiredRef.current = true;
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
    return <CardBack className={className} style={style} />;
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
