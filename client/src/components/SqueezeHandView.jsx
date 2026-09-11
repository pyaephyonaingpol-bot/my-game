import { useCallback } from 'react';
import { CardBack, CardFace, FloatingAssistiveToken } from './Card';
import { peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * Rule-accurate AssistiveTouch stack:
 * - Cards 1–2: fixed face-up first card under a draggable second-card cover
 * - Card 3 (after Hit): fixed face-up third card under a draggable CardBack cover
 *   — never auto-revealed; user must drag the cover away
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

  const firstCard = hand[0];
  const secondCard = hand[1] || null;
  const thirdCard = hand[2] || null;

  const firstPeeked = revealAll || isCardPeeked(seatIndex, 0, firstCard, peekedMap);
  const secondPeeked =
    !secondCard || revealAll || isCardPeeked(seatIndex, 1, secondCard, peekedMap);
  const thirdPeeked =
    !thirdCard || revealAll || isCardPeeked(seatIndex, 2, thirdCard, peekedMap);

  const awaitingThirdCover = Boolean(thirdCard && !thirdPeeked && !revealAll);
  const decisionReady = secondCard ? secondPeeked : firstPeeked;

  const onTopDragAway = () => {
    // Bottom face is already painted underneath for real-time peek while dragging.
    // Crossing the drag threshold unlocks Hit / Stay / Clear.
    markPeeked(0, firstCard);
    if (secondCard) markPeeked(1, secondCard);
  };

  const onThirdCoverDragAway = () => {
    // Only mark peeked after the user actually drags the cover off the 3rd card.
    markPeeked(2, thirdCard);
  };

  return (
    <div className={`skm-hand-view ${thirdCard ? 'is-triple' : 'is-pair'}`}>
      <div className="skm-stage-anchor" aria-label="Card stack">
        {/* BOTTOM — fixed face-up first card; always visible under the sliding top */}
        <div className="skm-fixed-bottom" aria-hidden="true">
          <CardFace card={firstCard} size="squeeze" className="skm-fixed-face" />
        </div>

        {/* TOP — AssistiveTouch free drag (2nd card). Moving it reveals bottom immediately. */}
        {secondCard && !revealAll && !secondPeeked && (
          <FloatingAssistiveToken
            className="skm-assistive-top"
            disabled={!active}
            dragAwayThreshold={64}
            onDragAway={onTopDragAway}
          >
            <CardFace card={secondCard} size="squeeze" className="skm-assistive-face" />
          </FloatingAssistiveToken>
        )}

        {secondCard && (secondPeeked || revealAll) && (
          <div className="skm-parked-top">
            <CardFace card={secondCard} size="squeeze" />
          </div>
        )}

        {/*
          After Hit — 3rd card stays face-down under a CardBack cover.
          Same drag mechanic as cards 1–2: user must swipe the top cover away.
          Do NOT render the 3rd face as the AssistiveTouch child (that was the
          instant-reveal bug), and do NOT start it pre-offset.
        */}
        {awaitingThirdCover && (
          <>
            <div className="skm-fixed-third" aria-hidden="true">
              <CardFace card={thirdCard} size="squeeze" className="skm-fixed-face" />
            </div>
            <FloatingAssistiveToken
              key={`third-cover-${thirdCard}`}
              className="skm-assistive-third"
              disabled={!active}
              dragAwayThreshold={64}
              onDragAway={onThirdCoverDragAway}
              initial={{ x: 0, y: 0 }}
            >
              <CardBack size="squeeze" className="skm-assistive-face" aria-label="Drag cover to reveal third card" />
            </FloatingAssistiveToken>
          </>
        )}

        {thirdCard && (thirdPeeked || revealAll) && (
          <div className="skm-parked-third">
            <CardFace card={thirdCard} size="squeeze" />
          </div>
        )}

        {/* Single-card hand: one AssistiveTouch face over the same fixed face (identity) */}
        {!secondCard && !revealAll && !firstPeeked && (
          <FloatingAssistiveToken
            className="skm-assistive-top"
            disabled={!active}
            dragAwayThreshold={64}
            onDragAway={() => markPeeked(0, firstCard)}
          >
            <CardFace card={firstCard} size="squeeze" className="skm-assistive-face" />
          </FloatingAssistiveToken>
        )}
      </div>

      {awaitingThirdCover && (
        <p className="skm-hand-caption">
          Drag the cover card away to reveal your third card
        </p>
      )}
      {!awaitingThirdCover && !decisionReady && (
        <p className="skm-hand-caption">
          Drag the top card freely — bottom stays fixed underneath
        </p>
      )}
      {!awaitingThirdCover && decisionReady && !revealAll && (
        <p className="skm-hand-caption skm-hand-caption-ready">
          {thirdCard && thirdPeeked
            ? 'Third card revealed — Stay or Clear'
            : 'Second card revealed — Hit, Stay, or Clear'}
        </p>
      )}
    </div>
  );
}
