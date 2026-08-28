import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { SqueezeHandView } from './SqueezeHandView';
import { isHandFullyPeeked, peekKey } from './peekUtils';
import './SqueezeModal.css';

/**
 * Full-screen Shan Koe Mee peek — first card face-up, squeeze the second, Hit/Stay inline.
 */
export function SqueezeModal({
  cards,
  open,
  seatIndex,
  peekedMap,
  onCardPeeked,
  onDismiss,
  showActions = false,
  canHit = false,
  canStay = false,
  onHit,
  onStay,
  handPoints,
  autoShan = false,
  naturalLabel,
}) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );

  const modalPeeked = useMemo(() => {
    const map = {};
    safeCards.forEach((card, i) => {
      if (peekedMap?.[`${i}-${card}`] || peekedMap?.[peekKey(seatIndex, i, card)]) {
        map[`${i}-${card}`] = true;
      }
    });
    return map;
  }, [safeCards, seatIndex, peekedMap]);

  const seatPeeked = useMemo(() => {
    const map = {};
    if (seatIndex == null) return map;
    safeCards.forEach((card, i) => {
      if (peekedMap?.[peekKey(seatIndex, i, card)] || peekedMap?.[`${i}-${card}`]) {
        map[peekKey(seatIndex, i, card)] = true;
      }
    });
    return map;
  }, [safeCards, seatIndex, peekedMap]);

  const fullyPeeked = isHandFullyPeeked(seatIndex, safeCards, seatPeeked);
  const actionsReady = fullyPeeked || autoShan;

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || !safeCards.length) return null;

  const modal = (
    <div className="squeeze-modal" role="dialog" aria-modal="true" aria-label="Your hand">
      <button
        type="button"
        className="squeeze-modal-close"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss?.();
        }}
        aria-label="Close"
      >
        ×
      </button>

      {!showActions && (
        <button
          type="button"
          className="squeeze-modal-scrim"
          onClick={onDismiss}
          aria-label="Close peek"
        />
      )}
      {showActions && <div className="squeeze-modal-scrim is-static" aria-hidden="true" />}

      <div className="squeeze-modal-body">
        <div className="squeeze-modal-stage">
          <SqueezeHandView
            cards={safeCards}
            peekedMap={modalPeeked}
            active
            onCardPeeked={(i, card) => onCardPeeked?.(i, card)}
          />
        </div>

        <p className="squeeze-modal-hint" aria-live="polite">
          {autoShan
            ? `Natural ${handPoints ?? ''} — stand automatically`
            : fullyPeeked
              ? `Your score: ${handPoints ?? '—'}`
              : 'Drag the corner to peek'}
        </p>

        {showActions && (
          <div className="squeeze-modal-actions">
            <button
              type="button"
              className="squeeze-action primary"
              disabled={!canHit || !actionsReady || autoShan}
              onClick={() => onHit?.()}
            >
              Draw 3rd Card (Hit)
            </button>
            <button
              type="button"
              className="squeeze-action ghost"
              disabled={!canStay || !actionsReady}
              onClick={() => onStay?.()}
            >
              Stand (Stay)
            </button>
          </div>
        )}

        {autoShan && naturalLabel && (
          <p className="squeeze-modal-natural">{naturalLabel}</p>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
