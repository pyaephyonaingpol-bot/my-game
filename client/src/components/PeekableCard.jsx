import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import './PeekableCard.css';

/**
 * Scratch / swipe-to-peek card.
 * Cover slides away as the player drags, revealing rank & suit for suspense.
 */
export function PeekableCard({
  card,
  className = '',
  locked = false,
  forceRevealed = false,
  onFullyRevealed,
}) {
  const [progress, setProgress] = useState(forceRevealed || locked ? 1 : 0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, progress: 0 });
  const fullyTold = useRef(forceRevealed || locked);

  useEffect(() => {
    if (forceRevealed || locked) {
      setProgress(1);
      fullyTold.current = true;
    }
  }, [forceRevealed, locked, card]);

  useEffect(() => {
    // New card → reset peek unless locked/forced.
    if (!forceRevealed && !locked) {
      setProgress(0);
      fullyTold.current = false;
    }
  }, [card, forceRevealed, locked]);

  const commitProgress = useCallback(
    (next) => {
      const clamped = Math.max(0, Math.min(1, next));
      setProgress(clamped);
      if (clamped >= 0.92 && !fullyTold.current) {
        fullyTold.current = true;
        setProgress(1);
        onFullyRevealed?.(card);
      }
    },
    [card, onFullyRevealed],
  );

  const onPointerDown = (e) => {
    if (locked || forceRevealed || progress >= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    startRef.current = { x: e.clientX, y: e.clientY, progress };
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startRef.current.x;
    const dy = startRef.current.y - e.clientY; // up = reveal
    // Prefer vertical swipe; allow horizontal scratch too.
    // Sensitive enough for short mouse drags and touch swipes.
    const delta = Math.max(dy, Math.abs(dx) * 0.9, (Math.abs(dx) + Math.abs(dy)) * 0.55);
    commitProgress(startRef.current.progress + delta / 48);
  };

  const onPointerUp = (e) => {
    if (!dragging) return;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    // Snap open if mostly revealed; otherwise ease back a little for suspense.
    if (progress >= 0.72) {
      commitProgress(1);
    } else if (progress < 0.12) {
      commitProgress(0);
    }
  };

  const { rank, suit } = parseCard(card);
  const interactive = !locked && !forceRevealed && progress < 1;
  const coverOffset = `${Math.round(progress * 108)}%`;

  return (
    <span
      className={[
        'peekable-card',
        suitClass(card),
        interactive ? 'peekable' : '',
        dragging ? 'dragging' : '',
        progress >= 1 ? 'revealed' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--peek': progress, '--cover-shift': coverOffset }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        progress >= 1
          ? `${rank}${suit}`
          : 'Swipe or drag to scratch and reveal this card'
      }
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          commitProgress(1);
        }
      }}
    >
      <span className="peek-face" aria-hidden={progress < 0.35}>
        <span className="card-rank">{rank}</span>
        <span className="card-suit">{suit}</span>
      </span>
      <span className="peek-cover" aria-hidden={progress >= 1}>
        <span className="peek-shine" />
        <span className="peek-hint">{progress < 0.15 ? 'Swipe' : ''}</span>
      </span>
    </span>
  );
}
