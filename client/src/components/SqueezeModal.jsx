import { useCallback, useEffect, useMemo, useState } from 'react';
import { SqueezeCard, SqueezeStack } from './SqueezeCard';
import './SqueezeModal.css';

/**
 * Focused full-screen squeeze view — large cards, minimal chrome.
 */
export function SqueezeModal({ cards, open, peekedMap, onCardPeeked, onDismiss, onComplete }) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );
  const cardsKey = safeCards.join('|');
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) setClosing(false);
  }, [open, cardsKey]);

  const peekedCount = safeCards.reduce(
    (n, card, i) => n + (peekedMap?.[`${i}-${card}`] ? 1 : 0),
    0,
  );
  const allPeeked = safeCards.length > 0 && peekedCount >= safeCards.length;

  const finish = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      onComplete?.();
      setClosing(false);
    }, 380);
  }, [closing, onComplete]);

  useEffect(() => {
    if (!open || !allPeeked || closing) return undefined;
    const t = window.setTimeout(finish, 500);
    return () => window.clearTimeout(t);
  }, [open, allPeeked, closing, finish]);

  if (!open || !safeCards.length) return null;

  const useStack = safeCards.length === 2;
  const activeCardIndex = safeCards.findIndex((card, i) => !peekedMap?.[`${i}-${card}`]);

  return (
    <div className={`squeeze-modal ${closing ? 'is-closing' : ''}`} role="dialog" aria-modal="true">
      <button type="button" className="squeeze-modal-close" onClick={onDismiss} aria-label="Close">
        ×
      </button>
      <div className="squeeze-modal-scrim" onClick={onDismiss} aria-hidden="true" />

      <div className="squeeze-modal-body">
        <div className="squeeze-modal-stage">
          {useStack ? (
            <SqueezeStack
              cards={safeCards}
              active={!closing}
              peekedMap={peekedMap}
              onCardPeeked={onCardPeeked}
            />
          ) : (
            safeCards.map((card, i) => {
              if (i !== (activeCardIndex >= 0 ? activeCardIndex : 0)) return null;
              const key = `${i}-${card}`;
              return (
                <SqueezeCard
                  key={key}
                  card={card}
                  active={!closing}
                  alreadyPeeked={Boolean(peekedMap?.[key])}
                  onPeeked={() => onCardPeeked?.(i, card)}
                />
              );
            })
          )}
        </div>

        <p className="squeeze-modal-hint" aria-live="polite">
          {allPeeked ? 'Done' : 'Drag corner or edge to peek'}
        </p>
      </div>
    </div>
  );
}
