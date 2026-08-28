import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from './Card';
import { SqueezeHandView } from './SqueezeHandView';
import { isHandFullyPeeked, peekKey } from './peekUtils';
import './SqueezeModal.css';

const RESULT_DWELL_MS = 2800;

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
  handLabel,
  autoShan = false,
  naturalLabel,
  myDecision,
}) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );
  const cardsKey = safeCards.join('|');

  const [phase, setPhase] = useState('peek');
  const resultTimer = useRef(0);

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
  const revealNatural = fullyPeeked && autoShan;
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

    if (myDecision === 'stay') {
      enterResult();
      return undefined;
    }

    if (revealNatural && myDecision === 'autoshan') {
      const t = window.setTimeout(enterResult, 1600);
      return () => window.clearTimeout(t);
    }

    if (myDecision === 'hit' && safeCards.length >= 3) {
      const t = window.setTimeout(enterResult, 800);
      return () => window.clearTimeout(t);
    }

    return undefined;
  }, [open, phase, fullyPeeked, myDecision, revealNatural, safeCards.length, enterResult]);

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

  if (!open || !safeCards.length) return null;

  const resultMessage = revealNatural
    ? `Natural ${handPoints ?? ''} — auto stand`
    : handLabel
      ? `${handLabel} · ${handPoints ?? '—'} pts`
      : `Your score: ${handPoints ?? '—'}`;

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
                <CardFace key={`result-${i}-${card}`} card={card} className="card-modal" />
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
                peekedMap={modalPeeked}
                active
                onCardPeeked={(i, card) => onCardPeeked?.(i, card)}
              />
            </div>

            <p className="squeeze-modal-hint" aria-live="polite">
              {myDecision === 'hit' && safeCards.length < 3
                ? 'Drawing your third card…'
                : revealNatural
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
                  disabled={!canHit || !actionsReady || revealNatural}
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
              </div>
            )}

            {revealNatural && naturalLabel && (
              <p className="squeeze-modal-natural">{naturalLabel}</p>
            )}
          </>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
