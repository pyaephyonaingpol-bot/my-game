import { useCallback } from 'react';
import { CardBack, CardFace, FloatingAssistiveToken } from './Card';
import { peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * Authentic SKM squeeze:
 *  - Two cards start face-down, stuck together
 *  - Bottom card never moves
 *  - Only the top card is dragged (AssistiveTouch)
 *  - Peek 1st, then 2nd; Hit optionally covers a 3rd underneath the same top drag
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
  const allPeeked = !awaitingCover;
  const peekingThird = nextIndex === 2;

  return (
    <div
      className={`skm-hand-view skm-stack-flow ${hand.length >= 3 ? 'is-triple' : hand.length === 2 ? 'is-pair' : 'is-single'}`}
    >
      <div className="skm-stage-anchor" aria-label="Stacked cards">
        {/* Fixed bottom card — never follows the drag. */}
        {awaitingCover && (
          <div className="skm-stack-bottom" aria-hidden="true">
            <CardBack size="squeeze" className="skm-fixed-back" />
          </div>
        )}

        {hand.map((card, i) => {
          if (!peeked[i]) return null;
          const slotClass =
            i >= 2 ? 'skm-parked-third' : i === 1 ? 'skm-parked-second' : 'skm-parked-first';
          return (
            <div key={`face-${i}-${card}`} className={slotClass} aria-hidden="true">
              <CardFace card={card} size="squeeze" className="skm-fixed-face" />
            </div>
          );
        })}

        {awaitingCover && (
          <div className="skm-fixed-face-slot skm-under-cover" aria-hidden="true">
            <CardFace card={coverCard} size="squeeze" className="skm-fixed-face" />
          </div>
        )}

        {awaitingCover && (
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
              aria-label={`Drag the top card to peek card ${nextIndex + 1}`}
            />
          </FloatingAssistiveToken>
        )}
      </div>

      {awaitingCover && (
        <p className="skm-hand-caption">
          {peekingThird
            ? 'Third card is covered underneath — drag the top card like AssistiveTouch'
            : nextIndex === 0
              ? 'Two cards face-down. Bottom stays — drag only the top card to peek the first'
              : 'Bottom stays put — drag the top card to peek the second'}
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
