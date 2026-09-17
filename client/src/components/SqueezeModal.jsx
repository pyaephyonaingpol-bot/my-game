import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from './Card';
import { SqueezeHandView } from './SqueezeHandView';
import { isHandFullyPeeked, peekKey, shouldStartFinishTimer, SKM_FINISH_SECONDS } from './peekUtils';
import './SqueezeModal.css';

const RESULT_DWELL_MS = 2800;

/**
 * Peek modal: two cards start 100% stacked.
 * Scratch the top, flip it face-up beside the pile, then scratch the next covering card.
 * A Hit 3rd card 100% covers the pile while earlier cards stay visible.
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
  isNatural = false,
}) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );
  const cardsKey = safeCards.join('|');

  const [phase, setPhase] = useState('peek');
  const [finishLeft, setFinishLeft] = useState(null);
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
  const finishArmed = shouldStartFinishTimer({
    fullyPeeked,
    cardCount: safeCards.length,
    decision: myDecision,
  });

  const enterResult = useCallback(() => {
    setPhase('result');
  }, []);

  const closeModal = useCallback(() => {
    window.clearTimeout(resultTimer.current);
    setFinishLeft(null);
    onDismiss?.();
  }, [onDismiss]);

  useEffect(() => {
    if (open) setPhase('peek');
  }, [open, cardsKey]);

  useEffect(() => {
    if (!open || phase !== 'peek') return undefined;
    if (!fullyPeeked) return undefined;
    if (myDecision === 'stay' || myDecision === 'forfeit') {
      enterResult();
    }
    return undefined;
  }, [open, phase, fullyPeeked, myDecision, enterResult]);

  useEffect(() => {
    if (!open || phase !== 'peek' || !showActions || !finishArmed) {
      setFinishLeft(null);
      return undefined;
    }

    setFinishLeft(SKM_FINISH_SECONDS);
    const started = Date.now();
    const id = window.setInterval(() => {
      const left = Math.max(0, SKM_FINISH_SECONDS - Math.floor((Date.now() - started) / 1000));
      setFinishLeft(left);
      if (left > 0) return;
      window.clearInterval(id);
      // Countdown never Stay's a 2-card hand — AutoShan requires pressing Finish.
      if (safeCards.length >= 3) {
        closeModal();
      }
    }, 200);

    return () => window.clearInterval(id);
  }, [open, phase, showActions, finishArmed, safeCards.length, closeModal]);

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
    setFinishLeft(null);
    onHit?.();
  };

  const handleStay = () => {
    setFinishLeft(null);
    onStay?.();
    enterResult();
  };

  const handleForfeit = () => {
    setFinishLeft(null);
    onForfeit?.();
    enterResult();
  };

  const handleFinish = () => {
    if (safeCards.length >= 3) {
      closeModal();
      return;
    }
    handleStay();
  };

  if (!open || !safeCards.length || seatIndex == null) return null;

  const resultMessage =
    myDecision === 'forfeit'
      ? 'Hand cleared — you gave up this round'
      : handLabel
        ? `${handLabel} · ${handPoints ?? '—'} pts`
        : `Your score: ${handPoints ?? '—'}`;

  const afterThird = myDecision === 'hit' && safeCards.length >= 3 && fullyPeeked;
  const naturalClaim = Boolean(isNatural) && safeCards.length === 2 && fullyPeeked && myDecision !== 'hit';
  const hintText = (() => {
    if (myDecision === 'hit' && safeCards.length < 3) return 'Drawing your third card…';
    if (myDecision === 'forfeit') return 'Hand cleared';
    if (!fullyPeeked) {
      if (safeCards.length >= 3) {
        return 'Second card stays face-up — scratch the third card covering the pile';
      }
      const peekedCount = safeCards.filter((card, i) =>
        Boolean(seatPeeked[peekKey(seatIndex, i, card)]),
      ).length;
      if (peekedCount >= 1) {
        return 'First card is flipped — scratch the second covering card';
      }
      return 'Two cards are 100% stacked. Scratch the top card first';
    }
    if (afterThird) {
      return finishLeft != null
        ? `Finish now, or auto-finish in ${finishLeft}s`
        : 'Tap Finish when ready';
    }
    if (naturalClaim) {
      return 'Natural 8/9 — Finish to auto-win, or Hit a 3rd to decline';
    }
    return 'Hit a third, or Finish to stand';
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
                {afterThird ? (
                  <button type="button" className="squeeze-action primary" onClick={handleFinish}>
                    Finish{finishLeft != null ? ` · ${finishLeft}s` : ''}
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
                      onClick={handleFinish}
                    >
                      {naturalClaim ? 'Finish · Auto win' : 'Finish'}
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
