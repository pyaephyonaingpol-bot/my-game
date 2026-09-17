import { useCallback } from 'react';
import { CardFace } from './Card';
import { SqueezeCard } from './SqueezeCard';
import { isAutoRevealed, peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (isAutoRevealed(cardIndex)) return true;
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * Authentic SKM squeeze:
 *  - 1st card face-up by default
 *  - 2nd (and 3rd after Hit) peeled line-by-line via SqueezeCard
 */
export function SqueezeHandView({
  cards,
  seatIndex,
  peekedMap,
  active,
  onCardPeeked,
  revealAll = false,
}) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];

  const markPeeked = useCallback(
    (index, card) => {
      if (!card) return;
      onCardPeeked?.(index, card);
    },
    [onCardPeeked],
  );

  if (!hand.length) return null;

  const peeked = hand.map(
    (card, i) => revealAll || isCardPeeked(seatIndex, i, card, peekedMap),
  );
  const interactivePending = peeked.findIndex((done, i) => i > 0 && !done);
  const allInteractiveDone = interactivePending < 0;

  return (
    <div
      className={`skm-hand-view skm-squeeze-flow ${hand.length >= 3 ? 'is-triple' : hand.length === 2 ? 'is-pair' : 'is-single'}`}
    >
      <div className="skm-card-row" aria-label="Your cards">
        {hand.map((card, i) => {
          const done = peeked[i];
          if (isAutoRevealed(i) || (done && i === 0)) {
            return (
              <div key={`face-${i}-${card}`} className="skm-slot skm-slot-open">
                <CardFace card={card} size="squeeze" className="skm-fixed-face" />
                <span className="skm-slot-label">1st</span>
              </div>
            );
          }

          if (done) {
            return (
              <div key={`face-${i}-${card}`} className="skm-slot skm-slot-open">
                <CardFace card={card} size="squeeze" className="skm-fixed-face" />
                <span className="skm-slot-label">{i === 1 ? '2nd' : '3rd'}</span>
              </div>
            );
          }

          const isActiveSqueeze = interactivePending === i;
          return (
            <div
              key={`squeeze-${i}-${card}`}
              className={`skm-slot skm-slot-squeeze ${isActiveSqueeze ? 'is-active' : 'is-waiting'}`}
            >
              <SqueezeCard
                card={card}
                active={Boolean(active && isActiveSqueeze)}
                alreadyPeeked={false}
                onPeeked={() => markPeeked(i, card)}
              />
              <span className="skm-slot-label">{i === 1 ? 'Squeeze 2nd' : 'Squeeze 3rd'}</span>
            </div>
          );
        })}
      </div>

      {!allInteractiveDone && (
        <p className="skm-hand-caption">
          First card is open — peel the next card line by line from the top-left corner
        </p>
      )}
      {allInteractiveDone && !revealAll && (
        <p className="skm-hand-caption skm-hand-caption-ready">
          {hand.length >= 3
            ? 'All cards revealed — Stay or Clear'
            : 'Cards ready — Hit, Stay, or Clear'}
        </p>
      )}
    </div>
  );
}
