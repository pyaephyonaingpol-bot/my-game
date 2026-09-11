import { CardBack, CardFace, FloatingAssistiveToken } from './Card';
import { SqueezeCard } from './SqueezeCard';
import { peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * Exact face-down stack (bottom fully hidden) + AssistiveTouch free drag.
 * Peel the top card’s top-left corner to reveal rank; that unlocks the next step.
 */
export function SqueezeHandView({
  cards,
  seatIndex,
  peekedMap,
  active,
  onCardPeeked,
  onCornerRevealed,
  revealAll = false,
}) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!hand.length) return null;

  const topIndex = 0;
  const bottomIndex = hand.length > 1 ? 1 : -1;
  const topCard = hand[topIndex];
  const bottomCard = bottomIndex >= 0 ? hand[bottomIndex] : null;

  const topPeeked = revealAll || isCardPeeked(seatIndex, topIndex, topCard, peekedMap);
  const bottomPeeked =
    !bottomCard ||
    revealAll ||
    isCardPeeked(seatIndex, bottomIndex, bottomCard, peekedMap);

  const showTopSqueeze = Boolean(topCard) && !topPeeked;

  return (
    <div className={`skm-hand-view ${hand.length > 2 ? 'is-triple' : 'is-pair'}`}>
      <FloatingAssistiveToken className="skm-assistive-stack" disabled={!active}>
        <div className="skm-exact-stack" aria-label="Stacked face-down cards">
          {/* Bottom card — stays face-down and fully covered until revealAll / peeked */}
          {bottomCard && (
            <div className="skm-stack-layer skm-stack-bottom">
              {bottomPeeked && revealAll ? (
                <CardFace card={bottomCard} size="squeeze" />
              ) : (
                <CardBack className="skm-stack-back" />
              )}
            </div>
          )}

          {/* Top card — exact overlay; peel TL corner to reveal */}
          <div className="skm-stack-layer skm-stack-top">
            {showTopSqueeze ? (
              <SqueezeCard
                card={topCard}
                active={active}
                alreadyPeeked={false}
                preferredMode="corner"
                onPeeked={() => onCardPeeked?.(topIndex, topCard)}
                onCornerRevealed={() => onCornerRevealed?.(topIndex, topCard)}
              />
            ) : (
              <CardFace card={topCard} size="squeeze" />
            )}
          </div>

          {/* Third card (hit) sits slightly offset once dealt */}
          {hand.length > 2 && (
            <div className="skm-stack-layer skm-stack-third">
              {isCardPeeked(seatIndex, 2, hand[2], peekedMap) || revealAll ? (
                <CardFace card={hand[2]} size="squeeze" className="compact" />
              ) : (
                <SqueezeCard
                  card={hand[2]}
                  active={active}
                  alreadyPeeked={false}
                  preferredMode="corner"
                  onPeeked={() => onCardPeeked?.(2, hand[2])}
                  onCornerRevealed={() => onCornerRevealed?.(2, hand[2])}
                />
              )}
            </div>
          )}
        </div>
      </FloatingAssistiveToken>

      {showTopSqueeze && (
        <p className="skm-hand-caption">
          Drag freely to move · Peel the top-left corner to reveal
        </p>
      )}
      {topPeeked && !revealAll && (
        <p className="skm-hand-caption skm-hand-caption-ready">
          Top-left revealed — decide Hit or Stay
        </p>
      )}
    </div>
  );
}
