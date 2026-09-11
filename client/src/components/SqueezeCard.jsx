import { useCallback, useEffect, useRef, useState } from 'react';
import { CardBack, CardFace } from './Card';
import {
  FULL_PEEK_LINES,
  coverTransform,
  isFullyPeeked,
  offsetToLines,
  revealClipPath,
  revealHint,
} from './squeezeReveal';
import './SqueezeCard.css';

const DRAG = { xMin: -140, xMax: 24, yMin: -118, yMax: 24 };

/**
 * Top-left corner squeeze — peel the cover to reveal rank/suit at the TL index only.
 * Dragging the cover does NOT move the AssistiveTouch stack (hotspot is marked).
 */
export function SqueezeCard({
  card,
  active = true,
  alreadyPeeked = false,
  preferredMode = 'corner',
  onPeeked,
  onCornerRevealed,
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [peeked, setPeeked] = useState(alreadyPeeked);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const peekedRef = useRef(alreadyPeeked);
  const offsetRef = useRef({ x: 0, y: 0 });
  const cornerNotified = useRef(alreadyPeeked);
  const rafId = useRef(0);
  const pending = useRef(null);

  useEffect(() => {
    peekedRef.current = alreadyPeeked;
    cornerNotified.current = alreadyPeeked;
    setPeeked(alreadyPeeked);
    if (!alreadyPeeked) {
      offsetRef.current = { x: 0, y: 0 };
      setOffset({ x: 0, y: 0 });
    }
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

  const clamp = useCallback(
    (ox, oy, dx, dy) => ({
      x: Math.max(DRAG.xMin, Math.min(DRAG.xMax, ox + dx)),
      y: Math.max(DRAG.yMin, Math.min(DRAG.yMax, oy + dy)),
    }),
    [],
  );

  const applyDrag = useCallback(
    (cx, cy) => {
      const next = clamp(
        dragStart.current.ox,
        dragStart.current.oy,
        cx - dragStart.current.x,
        cy - dragStart.current.y,
      );
      offsetRef.current = next;
      setOffset(next);
      const { lines } = offsetToLines(next);
      // Rank line (line 4) or earlier suit line — notify once TL number/suit is visible.
      if (lines >= 3 && !cornerNotified.current) {
        cornerNotified.current = true;
        onCornerRevealed?.(card);
      }
      if (isFullyPeeked(next)) lockPeek();
    },
    [clamp, lockPeek, card, onCornerRevealed],
  );

  const onDown = (e) => {
    if (!active || peekedRef.current) return;
    e.stopPropagation();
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
    e.stopPropagation();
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
    e.stopPropagation();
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
    // Snap back unless fully peeked — never leave a half-open reveal stuck.
    if (!peekedRef.current) {
      const { lines } = offsetToLines(offsetRef.current);
      if (lines >= FULL_PEEK_LINES) {
        lockPeek();
      } else {
        offsetRef.current = { x: 0, y: 0 };
        setOffset({ x: 0, y: 0 });
      }
    }
  };

  const { lines, mode } = offsetToLines(offset);
  const revealMode = isDragging ? mode : preferredMode;
  const clip = peeked ? 'none' : revealClipPath(lines, revealMode);
  const cover = peeked
    ? { transform: 'translate(-120%, -110%) rotate(12deg)', origin: '8% 8%' }
    : coverTransform(offset, revealMode);

  return (
    <div
      className={[
        'skm-squeeze-card',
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
      <div className="skm-squeeze-face-wrap" style={{ clipPath: peeked ? undefined : clip }}>
        <CardFace
          card={card}
          size="squeeze"
          className="skm-squeeze-face"
          cornerOnly={!peeked || lines < FULL_PEEK_LINES}
        />
      </div>

      {!peeked && (
        <div
          className="skm-squeeze-cover"
          data-reveal-hotspot="true"
          style={{ transform: cover.transform, transformOrigin: cover.origin }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="button"
          aria-label="Peel top-left corner to reveal rank"
        >
          <CardBack className="skm-cover-back" />
          <span className="skm-squeeze-grip skm-squeeze-grip-tl" aria-hidden="true" />
        </div>
      )}

      {!peeked && (
        <>
          <div className="skm-line-meter" aria-hidden="true">
            {Array.from({ length: FULL_PEEK_LINES }, (_, i) => (
              <span key={i} className={i < lines ? 'on' : ''} />
            ))}
          </div>
          <p className="skm-squeeze-hint">{revealHint(lines)}</p>
        </>
      )}
    </div>
  );
}
