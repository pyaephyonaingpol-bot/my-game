import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils.js';
import './Card.css';

/** Drag distance (relative to card size) required to commit a reveal on release. */
const REVEAL_THRESHOLD = 0.5;

/** How far the cover must travel (as a fraction of card width) to count as fully open. */
const FULL_TRAVEL = 0.85;

export function CardFace({ card, className = '' }) {
  const { rank, suit } = parseCard(card);
  return (
    <span className={`card-face ${suitClass(card)} ${className}`}>
      <span className="card-rank">{rank}</span>
      <span className="card-suit">{suit}</span>
    </span>
  );
}

export function CardBack({ className = '', style, ...pointerProps }) {
  return (
    <span className={`card-face card-back ${className}`} style={style} {...pointerProps} />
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
 * The face sits underneath; the back cover smoothly follows the pointer.
 * On release: if drag progress ≥ 50%, complete the reveal; otherwise snap back.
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
      // Complete the peel off-screen, then lock revealed.
      const finish = {
        x: width * 1.2,
        y: -height * 1.15,
      };
      flushOffset(finish);
      window.setTimeout(() => {
        setSettling(false);
        commitReveal();
      }, 220);
      return;
    }

    // Snap back under the finger threshold.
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
    return <CardBack className={className} />;
  }

  return <CardFace card={card} className={className} />;
}
