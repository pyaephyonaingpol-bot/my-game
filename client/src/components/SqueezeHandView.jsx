import { useCallback } from 'react';
import { CardBack, CardFace, FloatingAssistiveToken } from './Card';
import { peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * SKM squeeze:
 *  - Unrevealed cards sit 100% stacked (one flush pile)
 *  - Scratch the top cover; when done that card flips face-up beside the pile
 *  - Next facedown card stays fully covered until scratched
 *  - A 3rd Hit card 100% covers the pile while earlier cards stay visible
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
  const nextIndex = peeked.findIndex((done) => !done);
  const awaitingCover = nextIndex >= 0;
  const coverCard = awaitingCover ? hand[nextIndex] : null;
  const revealed = hand
    .map((card, i) => ({ card, i }))
    .filter(({ i }) => peeked[i]);
  const allPeeked = !awaitingCover;
  const peekingThird = nextIndex === 2;
  const hasRevealed = revealed.length > 0;

  return (
    <div
      className={[
        'skm-hand-view',
        'skm-stack-flow',
        hand.length >= 3 ? 'is-triple' : hand.length === 2 ? 'is-pair' : 'is-single',
        awaitingCover ? 'is-squeezing' : 'is-open',
        hasRevealed ? 'has-revealed' : 'is-flush-only',
      ].join(' ')}
    >
      <div className="skm-stage-anchor" aria-label="Stacked cards">
        {hasRevealed && (
          <div className="skm-revealed-fan" aria-hidden="true">
            {revealed.map(({ card, i }) => (
              <div
                key={`face-${i}-${card}`}
                className={`skm-revealed-card is-slot-${Math.min(i, 2)}`}
                data-slot={i}
              >
                <CardFace card={card} size="squeeze" className="skm-fixed-face" />
              </div>
            ))}
          </div>
        )}

        {awaitingCover && (
          <div className="skm-squeeze-slot">
            <div className="skm-stack-bottom" aria-hidden="true">
              <CardBack size="squeeze" className="skm-fixed-back" />
            </div>
            <div className="skm-under-cover" aria-hidden="true">
              <CardFace card={coverCard} size="squeeze" className="skm-fixed-face" />
            </div>
            <FloatingAssistiveToken
              key={`cover-${nextIndex}-${coverCard}`}
              className="skm-assistive-cover"
              disabled={!active}
              offScreenRatio={0.28}
              onDragAway={() => markPeeked(nextIndex, coverCard)}
              initial={{ x: 0, y: 0 }}
            >
              <CardBack
                size="squeeze"
                className="skm-assistive-face"
                aria-label={`Scratch the covering card to peek card ${nextIndex + 1}`}
              />
            </FloatingAssistiveToken>
          </div>
        )}
      </div>

      {awaitingCover && (
        <p className="skm-hand-caption">
          {peekingThird
            ? 'Second card is face-up — scratch the third card covering the pile'
            : nextIndex === 0
              ? 'Two cards fully stacked. Scratch the top card'
              : 'First card is flipped — scratch the second covering card'}
        </p>
      )}
      {allPeeked && !revealAll && (
        <p className="skm-hand-caption skm-hand-caption-ready">
          {hand.length >= 3
            ? 'Third card revealed — Finish, or wait 20 seconds'
            : 'Both cards peeked — Hit a third, or Finish'}
        </p>
      )}
    </div>
  );
}
