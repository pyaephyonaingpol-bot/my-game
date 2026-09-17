import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from './Card';
import { SqueezeHandView } from './SqueezeHandView';
import { isHandFullyPeeked, peekKey } from './peekUtils';
import './SqueezeModal.css';

const RESULT_DWELL_MS = 2800;

/**
 * Peek modal: first card open, second card line-by-line squeeze.
 * Hit / Stay / Clear stay available after interactive cards are revealed — never auto-win on 8/9.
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
  canForfeit = false,
  onHit,
  onStay,
  onForfeit,
  handPoints,
  handLabel,
  myDecision,
}) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );
  const cardsKey = safeCards.join('|');

  const [phase, setPhase] = useState('peek');
  const resultTimer = useRef(0);

  const seatPeeked = useMemo(() => {
    const map = {};
    if (seatIndex == null) return map;
    safeCards.forEach((card, i) => {
      if (peekedMap?.[peekKey(seatIndex, i, card)]) {
        map[peekKey(seatIndex, i, card)] = true;
      }
    });
    return map;
  }, [safeCards, seatIndex, peekedMap]);

  const fullyPeeked = isHandFullyPeeked(seatIndex, safeCards, seatPeeked);
  const actionsReady = fullyPeeked;

  const enterResult = useCallback(() => {
    setPhase('result');
  }, []);

  const closeModal = useCallback(() => {
    window.clearTimeout(resultTimer.current);
    onDismiss?.();
  }, [onDismiss]);

  useEffect(() => {
    if (open) setPhase('peek');
  }, [open, cardsKey]);

  useEffect(() => {
    if (!open || phase !== 'peek') return undefined;
    if (!fullyPeeked) return undefined;

    // Only Stay / Clear (forfeit) leave peek — never auto-finish on 8/9 or after Hit.
    // After Hit + 3rd-card uncover, the player dismisses manually.
    if (myDecision === 'stay' || myDecision === 'forfeit') {
      enterResult();
    }

    return undefined;
  }, [open, phase, fullyPeeked, myDecision, enterResult]);

  useEffect(() => {
    if (!open || phase !== 'result') return undefined;
    resultTimer.current = window.setTimeout(closeModal, RESULT_DWELL_MS);
    return () => window.clearTimeout(resultTimer.current);
  }, [open, phase, closeModal]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(resultTimer.current);
    };
  }, [open]);

  const handleHit = () => {
    onHit?.();
  };

  const handleStay = () => {
    onStay?.();
    enterResult();
  };

  const handleForfeit = () => {
    onForfeit?.();
    enterResult();
  };

  if (!open || !safeCards.length || seatIndex == null) return null;

  const resultMessage =
    myDecision === 'forfeit'
      ? 'Hand cleared — you gave up this round'
      : handLabel
        ? `${handLabel} · ${handPoints ?? '—'} pts`
        : `Your score: ${handPoints ?? '—'}`;

  const hintText = (() => {
    if (myDecision === 'hit' && safeCards.length < 3) return 'Drawing your third card…';
    if (myDecision === 'forfeit') return 'Hand cleared';
    if (!fullyPeeked) {
      return 'First card is open — squeeze the next card line by line from the top-left';
    }
    if (myDecision === 'hit' && safeCards.length >= 3) {
      return handPoints != null
        ? `Score ${handPoints} — tap Done when ready`
        : 'Third card revealed — tap Done when ready';
    }
    return handPoints != null
      ? `Score ${handPoints} — choose Hit, Stay, or Clear`
      : 'Choose Hit, Stay, or Clear — 8/9 never auto-finishes';
  })();

  const modal = (
    <div className="squeeze-modal" role="dialog" aria-modal="true" aria-label="Your hand">
      <button
        type="button"
        className="squeeze-modal-close"
        onClick={(e) => {
          e.stopPropagation();
          closeModal();
        }}
        aria-label="Close"
      >
        ×
      </button>

      {phase === 'peek' && !showActions && (
        <button
          type="button"
          className="squeeze-modal-scrim"
          onClick={closeModal}
          aria-label="Close peek"
        />
      )}
      {(phase === 'result' || (showActions && phase === 'peek')) && (
        <div className="squeeze-modal-scrim is-static" aria-hidden="true" />
      )}

      <div className="squeeze-modal-body">
        {phase === 'result' ? (
          <>
            <div className="skm-hand-result-cards">
              {safeCards.map((card, i) => (
                <CardFace key={`result-${i}-${card}`} card={card} size="modal" />
              ))}
            </div>
            <p className="squeeze-modal-hint squeeze-modal-result-msg" aria-live="polite">
              {myDecision === 'hit' ? 'Card drawn — ' : myDecision === 'stay' ? 'You stood — ' : ''}
              {resultMessage}
            </p>
            <button type="button" className="squeeze-action primary" onClick={closeModal}>
              Back to table
            </button>
          </>
        ) : (
          <>
            <div className="squeeze-modal-stage">
              <SqueezeHandView
                cards={safeCards}
                seatIndex={seatIndex}
                peekedMap={seatPeeked}
                active
                onCardPeeked={(i, card) => onCardPeeked?.(i, card)}
              />
            </div>

            <p className="squeeze-modal-hint" aria-live="polite">
              {hintText}
            </p>

            {showActions && (
              <div className="squeeze-modal-actions">
                {myDecision === 'hit' && safeCards.length >= 3 && fullyPeeked ? (
                  <button
                    type="button"
                    className="squeeze-action primary"
                    onClick={closeModal}
                  >
                    Done
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="squeeze-action primary"
                      disabled={!canHit || !actionsReady}
                      onClick={handleHit}
                    >
                      Draw 3rd Card (Hit)
                    </button>
                    <button
                      type="button"
                      className="squeeze-action ghost"
                      disabled={!canStay || !actionsReady}
                      onClick={handleStay}
                    >
                      Stand (Stay)
                    </button>
                    <button
                      type="button"
                      className="squeeze-action danger"
                      disabled={!(canForfeit || canStay) || !actionsReady}
                      onClick={handleForfeit}
                    >
                      Clear Cards
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
