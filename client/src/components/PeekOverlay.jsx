import { useEffect, useMemo, useState } from 'react';
import { ScratchCard } from './ScratchCard';
import { parseCard, suitClass } from './cardUtils';
import './PeekOverlay.css';

/**
 * Full-screen immersive peek: scratch each dealt card one-by-one,
 * then close when all are revealed.
 */
export function PeekOverlay({ cards, open, onComplete, title = 'Scratch to peek' }) {
  const safeCards = useMemo(
    () => (Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : []),
    [cards],
  );
  const cardsKey = safeCards.join('|');

  const [activeIndex, setActiveIndex] = useState(0);
  const [revealed, setRevealed] = useState({});
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setActiveIndex(0);
    setRevealed({});
    setClosing(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, cardsKey]);

  const revealedCount = safeCards.reduce(
    (n, card, i) => n + (revealed[`${i}-${card}`] ? 1 : 0),
    0,
  );
  const allRevealed = safeCards.length > 0 && revealedCount >= safeCards.length;

  useEffect(() => {
    if (!open || closing || !allRevealed) return undefined;
    setClosing(true);
    const timer = window.setTimeout(() => onComplete?.(), 750);
    return () => window.clearTimeout(timer);
  }, [open, closing, allRevealed, onComplete]);

  if (!open || safeCards.length === 0) return null;

  const markRevealed = (index, card) => {
    setRevealed((prev) => {
      const key = `${index}-${card}`;
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };

      let advance = -1;
      for (let i = index + 1; i < safeCards.length; i += 1) {
        if (!next[`${i}-${safeCards[i]}`]) {
          advance = i;
          break;
        }
      }
      if (advance < 0) {
        for (let i = 0; i < index; i += 1) {
          if (!next[`${i}-${safeCards[i]}`]) {
            advance = i;
            break;
          }
        }
      }
      if (advance >= 0) {
        window.setTimeout(() => setActiveIndex(advance), 320);
      }
      return next;
    });
  };

  return (
    <div
      className={`peek-overlay ${closing ? 'is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="peek-overlay-scrim" />
      <div className="peek-overlay-panel">
        <header className="peek-overlay-header">
          <p className="peek-kicker">Private peek</p>
          <h2>{title}</h2>
          <p className="peek-sub">
            Rub the foil with your finger or mouse. Reveal each card for suspense.
          </p>
        </header>

        <div className="peek-progress" aria-live="polite">
          {safeCards.map((card, i) => {
            const key = `${i}-${card}`;
            const done = Boolean(revealed[key]);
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
                aria-label={done ? `Card ${i + 1} revealed` : `Scratch card ${i + 1}`}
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
            {revealedCount}/{safeCards.length} revealed
          </span>
        </div>

        <div className="peek-stage">
          {safeCards.map((card, i) => {
            const key = `${i}-${card}`;
            const isActive = i === activeIndex;
            if (!isActive) {
              return (
                <button
                  key={`side-${key}`}
                  type="button"
                  className={`peek-side-card ${revealed[key] ? 'revealed' : ''}`}
                  onClick={() => setActiveIndex(i)}
                  aria-label={`Select card ${i + 1}`}
                >
                  {revealed[key] ? (
                    <span className={suitClass(card)}>
                      {parseCard(card).rank}
                      {parseCard(card).suit}
                    </span>
                  ) : (
                    <span>{i + 1}</span>
                  )}
                </button>
              );
            }
            return (
              <div key={key} className="peek-stage-card active">
                <ScratchCard
                  card={card}
                  active={isActive && !closing}
                  alreadyRevealed={Boolean(revealed[key])}
                  onFullyRevealed={() => markRevealed(i, card)}
                />
              </div>
            );
          })}
        </div>

        <footer className="peek-overlay-footer">
          {allRevealed || closing ? (
            <p className="peek-footer-msg">Hand ready — returning to table…</p>
          ) : (
            <p className="peek-footer-msg">
              Card {activeIndex + 1} of {safeCards.length} — keep scratching the foil
            </p>
          )}
        </footer>
      </div>
    </div>
  );
}
