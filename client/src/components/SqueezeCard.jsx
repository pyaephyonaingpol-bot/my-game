import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import {
  FULL_PEEK_LINES,
  REVEAL_LABELS,
  coverTransform,
  isFullyPeeked,
  offsetToLines,
  revealClipPath,
} from './squeezeReveal';
import './SqueezeCard.css';

const DRAG_LIMIT = { xMax: 120, yMin: -96, yMax: 16 };

/**
 * Authentic Shan Koe Mee squeeze: drag the card back from the corner or side.
 * Rank and suit stay fully hidden until lines are progressively revealed.
 */
export function SqueezeCard({
  card,
  active = true,
  alreadyPeeked = false,
  stackIndex = 0,
  preferredMode = 'corner',
  onPeeked,
  onRevealChange,
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [peeked, setPeeked] = useState(alreadyPeeked);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const peekedRef = useRef(alreadyPeeked);
  const rafId = useRef(0);
  const pendingPoint = useRef(null);
  const coverRef = useRef(null);
  const { rank, suit } = parseCard(card);

  const { lines, mode } = offsetToLines(offset);
  const revealMode = isDragging ? mode : preferredMode;
  const clipPath = revealClipPath(peeked ? FULL_PEEK_LINES : lines, peeked ? 'corner' : revealMode);
  const coverStyle = peeked
    ? { transform: 'translate(118%, -108%) rotate(-18deg)', origin: '92% 96%' }
    : coverTransform(offset, revealMode);

  useEffect(() => {
    peekedRef.current = alreadyPeeked;
    setPeeked(alreadyPeeked);
    if (alreadyPeeked) return;
    setOffset({ x: 0, y: 0 });
  }, [card, alreadyPeeked]);

  useEffect(
    () => () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    },
    [],
  );

  useEffect(() => {
    onRevealChange?.(peeked ? FULL_PEEK_LINES : lines, REVEAL_LABELS[peeked ? FULL_PEEK_LINES : lines]);
  }, [lines, peeked, onRevealChange]);

  const markPeeked = useCallback(() => {
    if (peekedRef.current) return;
    peekedRef.current = true;
    setPeeked(true);
    onPeeked?.(card);
  }, [card, onPeeked]);

  const clampOffset = useCallback((ox, oy, dx, dy) => {
    const x = Math.max(0, Math.min(DRAG_LIMIT.xMax, ox + dx));
    const y = Math.max(DRAG_LIMIT.yMin, Math.min(DRAG_LIMIT.yMax, oy + dy));
    return { x, y };
  }, []);

  const applyDrag = useCallback(
    (clientX, clientY) => {
      const dx = clientX - dragStart.current.x;
      const dy = clientY - dragStart.current.y;
      const next = clampOffset(dragStart.current.ox, dragStart.current.oy, dx, dy);
      setOffset(next);
      if (isFullyPeeked(next)) markPeeked();
    },
    [clampOffset, markPeeked],
  );

  const onPointerDown = (e) => {
    if (!active || peekedRef.current) return;
    dragging.current = true;
    setIsDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    if (coverRef.current) coverRef.current.classList.add('is-dragging');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (e) => {
    if (!dragging.current) return;
    pendingPoint.current = { x: e.clientX, y: e.clientY };
    if (rafId.current) return;
    rafId.current = requestAnimationFrame(() => {
      rafId.current = 0;
      const pt = pendingPoint.current;
      if (pt) applyDrag(pt.x, pt.y);
    });
  };

  const endDrag = (e) => {
    if (!dragging.current) return;
    dragging.current = false;
    setIsDragging(false);
    pendingPoint.current = null;
    if (coverRef.current) coverRef.current.classList.remove('is-dragging');
    if (rafId.current) {
      cancelAnimationFrame(rafId.current);
      rafId.current = 0;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (!peekedRef.current) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const showEdge = peeked || lines >= 1;
  const showSuitColor = peeked || lines >= 2;
  const showSuit = peeked || lines >= 3;
  const showFullRank = peeked || lines >= 4;

  return (
    <div
      className={[
        'squeeze-card',
        suitClass(card),
        active ? 'is-active' : '',
        peeked ? 'is-peeked' : '',
        isDragging ? 'is-dragging' : '',
        lines > 0 && !peeked ? 'is-squeezing' : '',
        revealMode === 'slide' ? 'mode-slide' : 'mode-corner',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--stack-index': stackIndex, '--squeeze-lines': peeked ? FULL_PEEK_LINES : lines }}
      data-lines={peeked ? FULL_PEEK_LINES : lines}
    >
      <div
        className="squeeze-face"
        aria-hidden={!peeked && lines === 0}
        style={{ clipPath: peeked ? 'none' : clipPath }}
      >
        <div className="squeeze-face-inner">
          <span className={`squeeze-corner top-left ${showFullRank ? 'show-rank' : ''}`}>
            <span className={`squeeze-rank ${showEdge ? 'show-edge' : ''}`}>{rank}</span>
            <span className={`squeeze-suit ${showSuit ? 'show-suit' : ''}`}>{suit}</span>
          </span>

          <span className={`squeeze-pip ${showSuit ? 'show-suit' : ''}`}>{suit}</span>

          <span className={`squeeze-corner bottom-right ${showFullRank ? 'show-rank' : ''}`}>
            <span className={`squeeze-rank ${showEdge ? 'show-edge' : ''}`}>{rank}</span>
            <span className={`squeeze-suit ${showSuit ? 'show-suit' : ''}`}>{suit}</span>
          </span>

          {showSuitColor && !showSuit && <div className="squeeze-suit-color-band" aria-hidden="true" />}

          {showEdge && !showFullRank && (
            <div className="squeeze-edge-guide" aria-hidden="true">
              <span className="squeeze-edge-line" />
              {lines >= 2 && <span className="squeeze-edge-line" />}
              {lines >= 3 && <span className="squeeze-edge-line" />}
            </div>
          )}
        </div>
      </div>

      {!peeked && (
        <div
          ref={coverRef}
          className="squeeze-cover"
          style={{
            transform: coverStyle.transform,
            transformOrigin: coverStyle.origin,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="squeeze-back-art" />
          <div className="squeeze-grip-zone corner" aria-hidden="true" />
          <div className="squeeze-grip-zone side" aria-hidden="true" />
          <div className="squeeze-grip-hint">
            <span>{preferredMode === 'slide' ? 'Slide aside →' : 'Lift corner ↑'}</span>
            <span>{preferredMode === 'slide' ? 'Or lift corner' : 'Or slide edge →'}</span>
          </div>
        </div>
      )}

      {!peeked && lines > 0 && (
        <div className="squeeze-line-meter" aria-live="polite">
          {Array.from({ length: FULL_PEEK_LINES }, (_, i) => (
            <span key={i} className={`squeeze-line-tick ${i < lines ? 'lit' : ''}`} />
          ))}
        </div>
      )}

      {peeked && (
        <div className="squeeze-peeked-badge" aria-live="polite">
          Peeked
        </div>
      )}
    </div>
  );
}

/**
 * Two-card stack: slide the top card aside to squeeze the one beneath.
 */
export function SqueezeStack({ cards, active, peekedMap, onCardPeeked, onRevealChange }) {
  const safe = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (safe.length === 0) return null;

  if (safe.length === 1) {
    return (
      <SqueezeCard
        card={safe[0]}
        active={active}
        alreadyPeeked={Boolean(peekedMap?.[`0-${safe[0]}`])}
        onPeeked={() => onCardPeeked?.(0, safe[0])}
        onRevealChange={onRevealChange}
      />
    );
  }

  const top = safe[safe.length - 1];
  const bottom = safe[safe.length - 2];
  const bottomKey = `0-${bottom}`;
  const topKey = `1-${top}`;
  const bottomDone = Boolean(peekedMap?.[bottomKey]);
  const topDone = Boolean(peekedMap?.[topKey]);

  return (
    <div className={`squeeze-stack ${active ? 'is-active' : ''}`}>
      <div className="squeeze-stack-bottom">
        <SqueezeCard
          card={bottom}
          active={active && !bottomDone}
          alreadyPeeked={bottomDone}
          stackIndex={0}
          preferredMode="corner"
          onPeeked={() => onCardPeeked?.(0, bottom)}
          onRevealChange={onRevealChange}
        />
      </div>
      <div className="squeeze-stack-top">
        <SqueezeCard
          card={top}
          active={active && !topDone}
          alreadyPeeked={topDone}
          stackIndex={1}
          preferredMode="slide"
          onPeeked={() => onCardPeeked?.(1, top)}
          onRevealChange={onRevealChange}
        />
      </div>
      <p className="squeeze-stack-hint">
        Slide the top card aside, then lift the corner of the card below
      </p>
    </div>
  );
}
