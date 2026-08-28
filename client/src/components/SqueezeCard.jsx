import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import './SqueezeCard.css';

const PEEK_DISTANCE = 44;

/**
 * Traditional Shan Koe Mee peek: drag the card back sideways or lift the
 * corner to glimpse rank/suit — no scratch canvas (keeps touch/mouse smooth).
 */
export function SqueezeCard({
  card,
  active = true,
  alreadyPeeked = false,
  stackIndex = 0,
  onPeeked,
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [peeked, setPeeked] = useState(alreadyPeeked);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const peekedRef = useRef(alreadyPeeked);
  const rafId = useRef(0);
  const pendingPoint = useRef(null);
  const { rank, suit } = parseCard(card);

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

  const checkPeeked = useCallback(
    (x, y) => {
      const dist = Math.hypot(x, y);
      if (dist >= PEEK_DISTANCE && !peekedRef.current) {
        peekedRef.current = true;
        setPeeked(true);
        onPeeked?.(card);
      }
    },
    [card, onPeeked],
  );

  const applyDrag = useCallback(
    (clientX, clientY) => {
      const dx = clientX - dragStart.current.x;
      const dy = clientY - dragStart.current.y;
      const x = Math.max(-24, Math.min(110, dragStart.current.ox + dx));
      const y = Math.max(-88, Math.min(28, dragStart.current.oy + dy));
      setOffset({ x, y });
      checkPeeked(x, y);
    },
    [checkPeeked],
  );

  const onPointerDown = (e) => {
    if (!active || peekedRef.current) return;
    dragging.current = true;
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

  const endDrag = (e) => {
    if (!dragging.current) return;
    dragging.current = false;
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
    if (!peekedRef.current) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const lift = offset.y < -8;
  const slide = offset.x > 12;
  const rotate = lift ? -14 + offset.y * 0.08 : offset.x * 0.06;

  return (
    <div
      className={[
        'squeeze-card',
        suitClass(card),
        active ? 'is-active' : '',
        peeked ? 'is-peeked' : '',
        lift ? 'is-lifting' : '',
        slide ? 'is-sliding' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--stack-index': stackIndex }}
    >
      <div className="squeeze-face" aria-hidden={!peeked && !lift && !slide}>
        <span className="squeeze-corner top-left">
          <span className="squeeze-rank">{rank}</span>
          <span className="squeeze-suit">{suit}</span>
        </span>
        <span className="squeeze-pip">{suit}</span>
        <span className="squeeze-corner bottom-right">
          <span className="squeeze-rank">{rank}</span>
          <span className="squeeze-suit">{suit}</span>
        </span>
        {(lift || slide) && (
          <div
            className="squeeze-reveal-window"
            style={{
              clipPath: lift
                ? 'polygon(58% 42%, 100% 0%, 100% 100%, 42% 100%)'
                : 'polygon(0 0, 38% 0, 38% 100%, 0 100%)',
            }}
          />
        )}
      </div>

      {!peeked && (
        <div
          className="squeeze-cover"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotate}deg)`,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="squeeze-back-art" />
          <div className="squeeze-grip-hint">
            <span>Slide →</span>
            <span>Lift corner ↑</span>
          </div>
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
 * Two-card stack: slide the top card to glimpse the one beneath (classic SKM).
 */
export function SqueezeStack({ cards, active, peekedMap, onCardPeeked }) {
  const safe = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (safe.length === 0) return null;

  if (safe.length === 1) {
    return (
      <SqueezeCard
        card={safe[0]}
        active={active}
        alreadyPeeked={Boolean(peekedMap?.[`0-${safe[0]}`])}
        onPeeked={() => onCardPeeked?.(0, safe[0])}
      />
    );
  }

  const top = safe[safe.length - 1];
  const bottom = safe[safe.length - 2];
  const bottomKey = `0-${bottom}`;
  const topKey = `1-${top}`;

  return (
    <div className={`squeeze-stack ${active ? 'is-active' : ''}`}>
      <div className="squeeze-stack-bottom">
        <SqueezeCard
          card={bottom}
          active={active && !peekedMap?.[bottomKey]}
          alreadyPeeked={Boolean(peekedMap?.[bottomKey])}
          stackIndex={0}
          onPeeked={() => onCardPeeked?.(0, bottom)}
        />
      </div>
      <div className="squeeze-stack-top">
        <SqueezeCard
          card={top}
          active={active && !peekedMap?.[topKey]}
          alreadyPeeked={Boolean(peekedMap?.[topKey])}
          stackIndex={1}
          onPeeked={() => onCardPeeked?.(1, top)}
        />
      </div>
      <p className="squeeze-stack-hint">Slide the top card aside to peek the one below</p>
    </div>
  );
}
