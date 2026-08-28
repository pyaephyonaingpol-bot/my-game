import { useCallback, useEffect, useMemo, useState } from 'react';
import { SqueezeCard, SqueezeStack } from './SqueezeCard';
import { parseCard, suitClass } from './cardUtils';
import './PeekOverlay.css';

/**
 * Full-screen Shan Koe Mee peek: squeeze/slide cards to glimpse corners —
 * no scratch canvas (avoids touch jank and UI freezes).
 */
export function PeekOverlay({
  cards,
  open,
  onComplete,
  onDismiss,
  title = 'Squeeze to peek',
}) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );
  const cardsKey = safeCards.join('|');

  const [activeIndex, setActiveIndex] = useState(0);
  const [peeked, setPeeked] = useState({});
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!open) {
      setClosing(false);
      return undefined;
    }
    setActiveIndex(0);
    setPeeked({});
    setClosing(false);
    return undefined;
  }, [open, cardsKey]);

  const peekedCount = safeCards.reduce(
    (n, card, i) => n + (peeked[`${i}-${card}`] ? 1 : 0),
    0,
  );
  const allPeeked = safeCards.length > 0 && peekedCount >= safeCards.length;

  const finish = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      onComplete?.();
      setClosing(false);
    }, 420);
  }, [closing, onComplete]);

  useEffect(() => {
    if (!open || !allPeeked || closing) return undefined;
    const timer = window.setTimeout(finish, 600);
    return () => window.clearTimeout(timer);
  }, [open, allPeeked, closing, finish]);

  const markPeeked = useCallback(
    (index, card) => {
      setPeeked((prev) => {
        const key = `${index}-${card}`;
        if (prev[key]) return prev;
        return { ...prev, [key]: true };
      });
    },
    [],
  );

  const handleDismiss = () => {
    onDismiss?.();
  };

  if (!open || safeCards.length === 0) return null;

  const showStack =
    safeCards.length === 2 &&
    !peeked[`0-${safeCards[0]}`] &&
    !peeked[`1-${safeCards[1]}`];

  return (
    <div
      className={`peek-overlay ${closing ? 'is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        className="peek-overlay-dismiss"
        aria-label="Close peek and return to table"
        onClick={handleDismiss}
      >
        ×
      </button>

      <div className="peek-overlay-scrim" onClick={handleDismiss} aria-hidden="true" />

      <div className="peek-overlay-panel">
        <header className="peek-overlay-header">
          <p className="peek-kicker">Private peek</p>
          <h2>{title}</h2>
          <p className="peek-sub">
            Drag a card sideways or lift the corner — just like squeezing at the table.
          </p>
        </header>

        <div className="peek-progress" aria-live="polite">
          {safeCards.map((card, i) => {
            const key = `${i}-${card}`;
            const done = Boolean(peeked[key]);
            const selected = i === activeIndex;
            return (
              <button
                key={key}
                type="button"
                className={[
                  'peek-thumb',
                  suitClass(card),
                  done ? 'done' : '',
                  selected ? 'selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setActiveIndex(i)}
                aria-label={done ? `Card ${i + 1} peeked` : `Peek card ${i + 1}`}
              >
                {done ? (
                  <>
                    <span className="peek-thumb-rank">{parseCard(card).rank}</span>
                    <span className="peek-thumb-suit">{parseCard(card).suit}</span>
                  </>
                ) : (
                  <span className="peek-thumb-back">{i + 1}</span>
                )}
              </button>
            );
          })}
          <span className="peek-count">
            {peekedCount}/{safeCards.length} peeked
          </span>
        </div>

        <div className="peek-stage">
          {showStack ? (
            <SqueezeStack
              cards={safeCards}
              active={!closing}
              peekedMap={peeked}
              onCardPeeked={markPeeked}
            />
          ) : (
            safeCards.map((card, i) => {
              const key = `${i}-${card}`;
              const isActive = i === activeIndex;
              if (!isActive) return null;
              return (
                <div key={key} className="peek-stage-card active">
                  <SqueezeCard
                    card={card}
                    active={!closing}
                    alreadyPeeked={Boolean(peeked[key])}
                    onPeeked={() => markPeeked(i, card)}
                  />
                </div>
              );
            })
          )}
        </div>

        <footer className="peek-overlay-footer">
          {allPeeked || closing ? (
            <p className="peek-footer-msg">Hand ready — returning to table…</p>
          ) : (
            <>
              <p className="peek-footer-msg">
                Card {Math.min(activeIndex + 1, safeCards.length)} of {safeCards.length} — squeeze to glimpse
              </p>
              <button type="button" className="peek-done-btn ghost" onClick={handleDismiss}>
                Back to table
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
