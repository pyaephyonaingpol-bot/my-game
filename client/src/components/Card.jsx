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

function pipSuitSize(size) {
  if (size === 'squeeze') return 64;
  if (size === 'modal') return 48;
  if (size === 'seat') return 18;
  return 28;
}

/**
 * Standard playing-card face:
 * - Red hearts/diamonds, black clubs/spades
 * - Rank + suit only in the top-left corner
 * - Large center suit pip (no bottom-right indices)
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
      {!cornerOnly && (
        <span className="card-pip" aria-hidden="true">
          <SuitIcon suit={suit} className="card-pip-icon" size={pipSuitSize(size)} />
        </span>
      )}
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
