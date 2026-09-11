import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import { SuitIcon } from './SuitIcon';
import './Card.css';

/**
 * Rank/suit index — top-left only (no bottom-right mirror).
 */
function CardCorner({ rank, suit }) {
  return (
    <span className="card-corner card-corner-tl">
      <span className="card-rank">{rank}</span>
      <SuitIcon suit={suit} className="card-suit-icon" size={14} />
    </span>
  );
}

export function CardFace({
  card,
  className = '',
  style,
  size = 'default',
  /** When true, only the top-left index is visible (center pip hidden). */
  cornerOnly = false,
}) {
  if (!card || card === 'back') return null;
  const { rank, suit } = parseCard(card);

  return (
    <span
      className={[
        'card-face',
        suitClass(card),
        size !== 'default' ? `card-${size}` : '',
        cornerOnly ? 'card-corner-only' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
    >
      <CardCorner rank={rank} suit={suit} />
      {!cornerOnly && (
        <span className="card-pip" aria-hidden="true">
          <SuitIcon suit={suit} className="card-pip-icon" size={size === 'squeeze' ? 52 : 36} />
        </span>
      )}
    </span>
  );
}

export function CardBack({
  className = '',
  style,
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
      className={`card-face card-back ${className}`}
      style={style}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      role={role}
      tabIndex={tabIndex}
      aria-label={ariaLabel}
      aria-hidden={onClick || onPointerDown ? undefined : 'true'}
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
 * AssistiveTouch-style free float — drag anywhere on screen without revealing.
 */
export function FloatingAssistiveToken({
  children,
  className = '',
  disabled = false,
  initial = { x: 0, y: 0 },
}) {
  const rootRef = useRef(null);
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const posRef = useRef(initial);
  const rafRef = useRef(0);
  const pendingRef = useRef(null);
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
    // Ignore peels that start on the reveal hotspot — those belong to SqueezeCard.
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
      // Soft clamp so the token stays mostly on-screen.
      const margin = 48;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      next.x = clamp(next.x, -vw / 2 + margin, vw / 2 - margin);
      next.y = clamp(next.y, -vh / 2 + margin, vh / 2 - margin);
      posRef.current = next;
      setPos(next);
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
      ref={rootRef}
      className={`assistive-token ${dragging ? 'is-dragging' : ''} ${className}`.trim()}
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {children}
    </div>
  );
}

/** Default Card export. */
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
