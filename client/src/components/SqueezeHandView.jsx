import { useCallback, useState } from 'react';
import { CardBack, CardFace, FloatingAssistiveToken } from './Card';
import { peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * Rule-accurate stack:
 * - Bottom card: fixed, non-interactive, hidden until the top card is dragged away
 * - Top card: AssistiveTouch free-drag with full face (no bottom-right index)
 * - After the top (2nd) card is dragged, Hit/Stay/Clear unlocks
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
  const [bottomExposed, setBottomExposed] = useState(false);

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

  const showBottomFace = revealAll || bottomExposed || firstPeeked;
  const decisionReady = secondCard ? secondPeeked : firstPeeked;

  const onTopDragAway = () => {
    // Dragging the top (2nd) AssistiveTouch card exposes the fixed bottom card
    // and completes the second-card reveal → unlocks Hit / Stay / Clear.
    setBottomExposed(true);
    markPeeked(0, firstCard);
    if (secondCard) markPeeked(1, secondCard);
  };

  const onThirdDragAway = () => {
    markPeeked(2, thirdCard);
  };

  return (
    <div className={`skm-hand-view ${thirdCard ? 'is-triple' : 'is-pair'}`}>
      <div className="skm-stage-anchor" aria-label="Card stack">
        {/* BOTTOM — fixed, non-draggable, non-clickable */}
        <div className="skm-fixed-bottom" aria-hidden="true">
          {secondCard ? (
            showBottomFace ? (
              <CardFace card={firstCard} size="squeeze" className="skm-fixed-face" />
            ) : (
              <CardBack className="skm-fixed-back" />
            )
          ) : (
            <CardBack className="skm-fixed-back" />
          )}
        </div>

        {/* TOP — AssistiveTouch free drag (2nd card with suits/values, no BR index) */}
        {secondCard && !revealAll && (
          <FloatingAssistiveToken
            className="skm-assistive-top"
            disabled={!active || secondPeeked}
            dragAwayThreshold={64}
            onDragAway={onTopDragAway}
          >
            <CardFace card={secondCard} size="squeeze" className="skm-assistive-face" />
          </FloatingAssistiveToken>
        )}

        {secondCard && secondPeeked && !thirdCard && (
          <div className="skm-parked-top">
            <CardFace card={secondCard} size="squeeze" />
          </div>
        )}

        {/* After Hit — 3rd card as AssistiveTouch cover/face */}
        {thirdCard && !thirdPeeked && !revealAll && (
          <FloatingAssistiveToken
            className="skm-assistive-third"
            disabled={!active}
            dragAwayThreshold={56}
            onDragAway={onThirdDragAway}
            initial={{ x: 28, y: -18 }}
          >
            <CardFace card={thirdCard} size="squeeze" className="skm-assistive-face" />
          </FloatingAssistiveToken>
        )}

        {thirdCard && (thirdPeeked || revealAll) && (
          <div className="skm-parked-third">
            <CardFace card={thirdCard} size="squeeze" />
          </div>
        )}

        {!secondCard && (
          <FloatingAssistiveToken
            className="skm-assistive-top"
            disabled={!active || firstPeeked}
            dragAwayThreshold={64}
            onDragAway={() => markPeeked(0, firstCard)}
          >
            <CardFace card={firstCard} size="squeeze" className="skm-assistive-face" />
          </FloatingAssistiveToken>
        )}
      </div>

      {!decisionReady && (
        <p className="skm-hand-caption">
          Drag the top card freely — bottom stays fixed underneath
        </p>
      )}
      {decisionReady && !revealAll && (
        <p className="skm-hand-caption skm-hand-caption-ready">
          Second card revealed — Hit, Stay, or Clear
        </p>
      )}
    </div>
  );
}
