import { useCallback } from 'react';
import { CardBack, CardFace, FloatingAssistiveToken } from './Card';
import { peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * AssistiveTouch cover stack — every card starts under a CardBack cover.
 *
 * Flow:
 *  1st card: face under draggable cover → drag cover off-screen to reveal
 *  2nd card: next cover appears → drag off-screen to reveal
 *  3rd card (after Hit): same cover drag — never auto-reveals
 *
 * Covers never snap away early; reveal commits only after a full off-screen drag.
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

  // Next card that still needs its cover dragged off-screen.
  const nextIndex = peeked.findIndex((done) => !done);
  const awaitingCover = nextIndex >= 0;
  const coverCard = awaitingCover ? hand[nextIndex] : null;
  const allPeeked = !awaitingCover;

  return (
    <div
      className={`skm-hand-view ${hand.length >= 3 ? 'is-triple' : hand.length === 2 ? 'is-pair' : 'is-single'}`}
    >
      <div className="skm-stage-anchor" aria-label="Card stack">
        {/* Revealed faces stay fixed underneath — never re-cover once peeked */}
        {hand.map((card, i) => {
          if (!peeked[i]) return null;
          // Active covered slot uses the center; park earlier cards to the side.
          const isParked = awaitingCover ? i < nextIndex : i > 0;
          const slotClass = !isParked
            ? 'skm-fixed-face-slot'
            : i >= 2
              ? 'skm-parked-third'
              : i === 1
                ? 'skm-parked-second'
                : 'skm-parked-first';
          return (
            <div
              key={`face-${i}-${card}`}
              className={slotClass}
              aria-hidden={isParked ? true : undefined}
            >
              <CardFace card={card} size="squeeze" className="skm-fixed-face" />
            </div>
          );
        })}

        {/* Current card face under the cover (hidden until cover leaves the screen) */}
        {awaitingCover && (
          <div className="skm-fixed-face-slot skm-under-cover" aria-hidden="true">
            <CardFace card={coverCard} size="squeeze" className="skm-fixed-face" />
          </div>
        )}

        {/* Draggable CardBack cover — one at a time, full off-screen drag required */}
        {awaitingCover && (
          <FloatingAssistiveToken
            key={`cover-${nextIndex}-${coverCard}`}
            className="skm-assistive-cover"
            disabled={!active}
            offScreenRatio={0.42}
            onDragAway={() => markPeeked(nextIndex, coverCard)}
            initial={{ x: 0, y: 0 }}
          >
            <CardBack
              size="squeeze"
              className="skm-assistive-face"
              aria-label={`Drag cover fully off screen to reveal card ${nextIndex + 1}`}
            />
          </FloatingAssistiveToken>
        )}
      </div>

      {awaitingCover && (
        <p className="skm-hand-caption">
          Drag the cover fully off the screen to reveal card {nextIndex + 1}
        </p>
      )}
      {allPeeked && !revealAll && (
        <p className="skm-hand-caption skm-hand-caption-ready">
          {hand.length >= 3
            ? 'All cards revealed — Stay or Clear'
            : 'Cards revealed — Hit, Stay, or Clear'}
        </p>
      )}
    </div>
  );
}
