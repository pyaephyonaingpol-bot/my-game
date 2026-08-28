import { useCallback, useEffect, useRef, useState } from 'react';
import { CardBack, CardFace } from './Card';
import './PeekableCard.css';

const DRAG_THRESHOLD = 28;
const TAP_MAX_MOVE = 10;

/**
 * Inline table peek — tap to flip, or drag up/side to slide the cover away.
 * Transform-only; no canvas or overlay.
 */
export function PeekableCard({ card, className = '', style, onPeeked }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [flipping, setFlipping] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef(false);
  const moved = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const rafId = useRef(0);
  const pendingPoint = useRef(null);
  const rootRef = useRef(null);

  useEffect(
    () => () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    },
    [],
  );

  const completePeek = useCallback(() => {
    onPeeked?.(card);
  }, [card, onPeeked]);

  const clampOffset = useCallback((ox, oy, dx, dy) => {
    const x = Math.max(-72, Math.min(72, ox + dx));
    const y = Math.max(-88, Math.min(24, oy + dy));
    return { x, y };
  }, []);

  const applyDrag = useCallback(
    (clientX, clientY) => {
      const dx = clientX - dragStart.current.x;
      const dy = clientY - dragStart.current.y;
      if (Math.abs(dx) > TAP_MAX_MOVE || Math.abs(dy) > TAP_MAX_MOVE) {
        moved.current = true;
      }
      const next = clampOffset(dragStart.current.ox, dragStart.current.oy, dx, dy);
      setOffset(next);
    },
    [clampOffset],
  );

  const onPointerDown = (e) => {
    dragging.current = true;
    setIsDragging(true);
    moved.current = false;
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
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

  const onPointerUp = (e) => {
    if (!dragging.current) return;
    dragging.current = false;
    setIsDragging(false);
    pendingPoint.current = null;
    if (rafId.current) {
      cancelAnimationFrame(rafId.current);
      rafId.current = 0;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    const dist = Math.hypot(offset.x, offset.y);
    if (moved.current && dist >= DRAG_THRESHOLD) {
      completePeek();
      return;
    }

    if (!moved.current) {
      setFlipping(true);
      window.setTimeout(completePeek, 320);
      return;
    }

    setOffset({ x: 0, y: 0 });
  };

  const slideOpen = Math.hypot(offset.x, offset.y) >= DRAG_THRESHOLD;

  return (
    <div
      ref={rootRef}
      className={[
        'peekable-card',
        className,
        flipping ? 'is-flipping' : '',
        slideOpen ? 'is-slide-open' : '',
        isDragging ? 'is-dragging' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="button"
      tabIndex={0}
      aria-label="Peek card"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setFlipping(true);
          window.setTimeout(completePeek, 320);
        }
      }}
    >
      <CardFace card={card} className="peekable-face" aria-hidden="true" />
      <div
        className="peekable-cover"
        style={{
          transform: flipping
            ? 'translateY(-108%) rotate(6deg)'
            : `translate(${offset.x}px, ${offset.y}px)`,
        }}
      >
        <CardBack className="peekable-back" />
      </div>
    </div>
  );
}
