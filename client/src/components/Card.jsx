import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import { SuitIcon } from './SuitIcon';
import './Card.css';

/** Drag progress required to commit a reveal on release. */
const REVEAL_THRESHOLD = 0.5;

/** Cover travel (fraction of card size) that counts as fully open. */
const FULL_TRAVEL = 0.85;

function CardCorner({ rank, suit, inverted = false }) {
  return (
    <span className={`card-corner ${inverted ? 'card-corner-br' : 'card-corner-tl'}`}>
      <span className="card-rank">{rank}</span>
      <SuitIcon suit={suit} className="card-suit-icon" size={14} />
    </span>
  );
}

export function CardFace({ card, className = '', style, size = 'default' }) {
  if (!card || card === 'back') return null;
  const { rank, suit } = parseCard(card);

  return (
    <span
      className={[
        'card-face',
        suitClass(card),
        size !== 'default' ? `card-${size}` : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
    >
      <CardCorner rank={rank} suit={suit} />
      <span className="card-pip" aria-hidden="true">
        <SuitIcon suit={suit} className="card-pip-icon" size={size === 'squeeze' ? 52 : 36} />
      </span>
      <CardCorner rank={rank} suit={suit} inverted />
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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function progressFromOffset(offset, width, height) {
  if (!width || !height) return 0;
  // Corner peel: upward + rightward drag opens the cover.
  const travelX = Math.max(0, offset.x) / (width * FULL_TRAVEL);
  const travelY = Math.max(0, -offset.y) / (height * FULL_TRAVEL);
  return clamp(Math.max(travelX, travelY), 0, 1);
}

/**
 * Scratch / swipe reveal card.
 * Face sits underneath; the back cover follows the pointer smoothly.
 * On release: progress ≥ 50% completes the reveal; otherwise snaps back.
 */
export function ScratchCard({
  card,
  revealed: revealedProp = false,
  disabled = false,
  className = '',
  onReveal,
}) {
  const rootRef = useRef(null);
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const offsetRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef(0);
  const pendingRef = useRef(null);
  const revealedRef = useRef(revealedProp);

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const [revealed, setRevealed] = useState(revealedProp);

  useEffect(() => {
    revealedRef.current = revealedProp;
    setRevealed(revealedProp);
    if (revealedProp) {
      offsetRef.current = { x: 0, y: 0 };
      setOffset({ x: 0, y: 0 });
    }
  }, [card, revealedProp]);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const commitReveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setRevealed(true);
    setOffset({ x: 0, y: 0 });
    offsetRef.current = { x: 0, y: 0 };
    onReveal?.(card);
  }, [card, onReveal]);

  const flushOffset = useCallback((next) => {
    offsetRef.current = next;
    setOffset(next);
  }, []);

  const onPointerDown = (e) => {
    if (disabled || revealedRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    draggingRef.current = true;
    setDragging(true);
    setSettling(false);
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offsetRef.current.x,
      oy: offsetRef.current.y,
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

      const rect = rootRef.current?.getBoundingClientRect();
      const maxX = (rect?.width || 120) * 1.15;
      const maxY = (rect?.height || 160) * 1.15;

      const next = {
        x: clamp(startRef.current.ox + (point.x - startRef.current.x), 0, maxX),
        y: clamp(startRef.current.oy + (point.y - startRef.current.y), -maxY, maxY * 0.25),
      };
      flushOffset(next);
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

    if (revealedRef.current) return;

    const rect = rootRef.current?.getBoundingClientRect();
    const width = rect?.width || 1;
    const height = rect?.height || 1;
    const progress = progressFromOffset(offsetRef.current, width, height);

    setSettling(true);

    if (progress >= REVEAL_THRESHOLD) {
      flushOffset({ x: width * 1.2, y: -height * 1.15 });
      window.setTimeout(() => {
        setSettling(false);
        commitReveal();
      }, 220);
      return;
    }

    flushOffset({ x: 0, y: 0 });
    window.setTimeout(() => setSettling(false), 220);
  };

  if (revealed) {
    return (
      <span className={`scratch-card is-revealed ${className}`.trim()} ref={rootRef}>
        <CardFace card={card} className="scratch-card-face" />
      </span>
    );
  }

  const progress = (() => {
    const rect = rootRef.current?.getBoundingClientRect();
    return progressFromOffset(offset, rect?.width || 120, rect?.height || 160);
  })();

  const coverTransform = `translate(${offset.x}px, ${offset.y}px) rotate(${offset.x * 0.04 - offset.y * 0.03}deg)`;

  return (
    <span
      ref={rootRef}
      className={[
        'scratch-card',
        dragging ? 'is-dragging' : '',
        settling ? 'is-settling' : '',
        progress > 0 ? 'is-scratching' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <CardFace card={card} className="scratch-card-face" />

      <span
        className="scratch-card-cover"
        style={{ transform: coverTransform }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Drag to reveal card"
      >
        <CardBack className="scratch-card-back" />
        <span className="scratch-card-hint" aria-hidden="true" />
      </span>
    </span>
  );
}

/** Default Card export — scratchable when `scratchable` is true. */
export function Card({
  card,
  face = 'front',
  scratchable = false,
  revealed = false,
  disabled = false,
  className = '',
  onReveal,
  size = 'default',
  style,
}) {
  if (scratchable) {
    return (
      <ScratchCard
        card={card}
        revealed={revealed}
        disabled={disabled}
        className={className}
        onReveal={onReveal}
      />
    );
  }

  if (face === 'back' || card === 'back') {
    return <CardBack className={className} style={style} />;
  }

  return <CardFace card={card} className={className} style={style} size={size} />;
}
