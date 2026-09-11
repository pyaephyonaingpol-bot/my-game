import { CardFace } from './Card';
import { SqueezeCard } from './SqueezeCard';
import { isAutoRevealed, peekKey } from './peekUtils';
import './SqueezeHandView.css';

function isCardPeeked(seatIndex, cardIndex, card, peekedMap) {
  if (seatIndex == null) return Boolean(peekedMap?.[`${cardIndex}-${card}`]);
  return Boolean(peekedMap?.[peekKey(seatIndex, cardIndex, card)]);
}

/**
 * Authentic SKM hand: face-up cards overlap the hidden card you squeeze underneath.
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
  if (!hand.length) return null;

  const squeezeIndex = hand.findIndex(
    (card, i) =>
      !revealAll &&
      !isAutoRevealed(i, hand.length) &&
      !isCardPeeked(seatIndex, i, card, peekedMap),
  );

  const knownCards = hand.filter((card, i) => {
    if (!revealAll && i === squeezeIndex) return false;
    return (
      revealAll ||
      isAutoRevealed(i, hand.length) ||
      isCardPeeked(seatIndex, i, card, peekedMap)
    );
  });

  const squeezeCard = squeezeIndex >= 0 ? hand[squeezeIndex] : null;
  const showSqueeze =
    squeezeCard &&
    !revealAll &&
    !isCardPeeked(seatIndex, squeezeIndex, squeezeCard, peekedMap);

  if (hand.length === 1) {
    return (
      <div className="skm-hand-view skm-hand-single">
        {showSqueeze ? (
          <SqueezeCard
            card={squeezeCard}
            active={active}
            alreadyPeeked={false}
            onPeeked={() => onCardPeeked?.(squeezeIndex, squeezeCard)}
          />
        ) : (
          <CardFace card={hand[0]} size="squeeze" />
        )}
      </div>
    );
  }

  return (
    <div className={`skm-hand-view ${hand.length > 2 ? 'is-triple' : 'is-pair'}`}>
      <div className="skm-hand-stack">
        {knownCards.map((card, i) => (
          <div
            key={`known-${i}-${card}`}
            className="skm-stack-known"
            style={{ '--stack-i': i }}
          >
            <CardFace
              card={card}
              size={hand.length > 2 ? 'modal' : 'squeeze'}
              className={hand.length > 2 ? 'compact' : ''}
            />
          </div>
        ))}

        <div className="skm-stack-squeeze">
          {showSqueeze ? (
            <SqueezeCard
              card={squeezeCard}
              active={active}
              alreadyPeeked={false}
              preferredMode="corner"
              onPeeked={() => onCardPeeked?.(squeezeIndex, squeezeCard)}
            />
          ) : (
            <CardFace card={hand[hand.length - 1]} size="squeeze" />
          )}
        </div>
      </div>

      {showSqueeze && (
        <p className="skm-hand-caption">
          Lift the bottom-right corner slowly to peek
        </p>
      )}
    </div>
  );
}
