import { useCallback, useEffect, useRef, useState } from 'react';
import { CardBack } from './Card';
import { parseCard, suitClass } from './cardUtils';
import './Card.css';
import {
  FULL_PEEK_LINES,
  coverTransform,
  isFullyPeeked,
  offsetToLines,
  revealClipPath,
} from './squeezeReveal';
import './SqueezeCard.css';

const DRAG = { xMax: 130, yMin: -104, yMax: 20 };

/**
 * Large modal squeeze card — progressive line-by-line corner/slide peek.
 */
export function SqueezeCard({
  card,
  active = true,
  alreadyPeeked = false,
  preferredMode = 'corner',
  onPeeked,
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [peeked, setPeeked] = useState(alreadyPeeked);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const peekedRef = useRef(alreadyPeeked);
  const rafId = useRef(0);
  const pending = useRef(null);
  const { rank, suit } = parseCard(card);

  useEffect(() => {
    peekedRef.current = alreadyPeeked;
    setPeeked(alreadyPeeked);
    if (!alreadyPeeked) setOffset({ x: 0, y: 0 });
  }, [card, alreadyPeeked]);

  useEffect(
    () => () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    },
    [],
  );

  const lockPeek = useCallback(() => {
    if (peekedRef.current) return;
    peekedRef.current = true;
    setPeeked(true);
    onPeeked?.(card);
  }, [card, onPeeked]);

  const clamp = useCallback((ox, oy, dx, dy) => ({
    x: Math.max(0, Math.min(DRAG.xMax, ox + dx)),
    y: Math.max(DRAG.yMin, Math.min(DRAG.yMax, oy + dy)),
  }), []);

  const applyDrag = useCallback(
    (cx, cy) => {
      const next = clamp(
        dragStart.current.ox,
        dragStart.current.oy,
        cx - dragStart.current.x,
        cy - dragStart.current.y,
      );
      setOffset(next);
      if (isFullyPeeked(next)) lockPeek();
    },
    [clamp, lockPeek],
  );

  const onDown = (e) => {
    if (!active || peekedRef.current) return;
    dragging.current = true;
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onMove = (e) => {
    if (!dragging.current) return;
    pending.current = { x: e.clientX, y: e.clientY };
    if (rafId.current) return;
    rafId.current = requestAnimationFrame(() => {
      rafId.current = 0;
      const p = pending.current;
      if (p) applyDrag(p.x, p.y);
    });
  };

  const onUp = (e) => {
    if (!dragging.current) return;
    dragging.current = false;
    setIsDragging(false);
    pending.current = null;
    if (rafId.current) {
      cancelAnimationFrame(rafId.current);
      rafId.current = 0;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (!peekedRef.current) setOffset({ x: 0, y: 0 });
  };

  const { lines, mode } = offsetToLines(offset);
  const revealMode = isDragging ? mode : preferredMode;
  const clip = peeked ? 'none' : revealClipPath(lines, revealMode);
  const cover = peeked
    ? { transform: 'translate(120%, -110%) rotate(-12deg)', origin: '94% 96%' }
    : coverTransform(offset, revealMode);

  const showEdge = peeked || lines >= 1;
  const showSuitColor = peeked || lines >= 2;
  const showSuit = peeked || lines >= 3;
  const showRank = peeked || lines >= 4;

  return (
    <div
      className={[
        'skm-squeeze-card',
        suitClass(card),
        active ? 'is-active' : '',
        peeked ? 'is-peeked' : '',
        isDragging ? 'is-dragging' : '',
        lines > 0 ? 'is-squeezing' : '',
        revealMode === 'slide' ? 'mode-slide' : 'mode-corner',
      ]
        .filter(Boolean)
        .join(' ')}
      data-lines={peeked ? FULL_PEEK_LINES : lines}
    >
      <div
        className={`skm-squeeze-face card-face card-squeeze ${suitClass(card)}`}
        style={{ clipPath: peeked ? undefined : clip }}
      >
        <span className={`card-corner card-corner-tl ${showRank ? 'show-rank' : ''}`}>
          <span className={`card-rank ${showEdge ? 'edge' : ''}`}>{rank}</span>
          <span className={`card-suit ${showSuit ? 'on' : ''}`}>{suit}</span>
        </span>
        <span className={`card-pip ${showSuit ? 'on' : ''}`}>{suit}</span>
        <span className={`card-corner card-corner-br ${showRank ? 'show-rank' : ''}`}>
          <span className={`card-rank ${showEdge ? 'edge' : ''}`}>{rank}</span>
          <span className={`card-suit ${showSuit ? 'on' : ''}`}>{suit}</span>
        </span>
        {showSuitColor && !showSuit && <div className="skm-suit-band" />}
      </div>

      {!peeked && (
        <div
          className="skm-squeeze-cover"
          style={{ transform: cover.transform, transformOrigin: cover.origin }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <CardBack className="skm-cover-back" />
        </div>
      )}

      {!peeked && (
        <div className="skm-line-meter" aria-hidden="true">
          {Array.from({ length: FULL_PEEK_LINES }, (_, i) => (
            <span key={i} className={i < lines ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Classic two-card stack — slide top, squeeze bottom. */
export function SqueezeStack({ cards, active, peekedMap, onCardPeeked }) {
  const list = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!list.length) return null;

  if (list.length === 1) {
    return (
      <SqueezeCard
        card={list[0]}
        active={active}
        alreadyPeeked={Boolean(peekedMap?.[`0-${list[0]}`])}
        onPeeked={() => onCardPeeked?.(0, list[0])}
      />
    );
  }

  const bottom = list[list.length - 2];
  const top = list[list.length - 1];

  return (
    <div className="skm-squeeze-stack">
      <div className="skm-stack-bottom">
        <SqueezeCard
          card={bottom}
          active={active && !peekedMap?.[`0-${bottom}`]}
          alreadyPeeked={Boolean(peekedMap?.[`0-${bottom}`])}
          preferredMode="corner"
          onPeeked={() => onCardPeeked?.(0, bottom)}
        />
      </div>
      <div className="skm-stack-top">
        <SqueezeCard
          card={top}
          active={active && !peekedMap?.[`1-${top}`]}
          alreadyPeeked={Boolean(peekedMap?.[`1-${top}`])}
          preferredMode="slide"
          onPeeked={() => onCardPeeked?.(1, top)}
        />
      </div>
    </div>
  );
}
