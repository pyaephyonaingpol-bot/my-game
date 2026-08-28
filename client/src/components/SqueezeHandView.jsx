import { CardFace } from './Card';
import { SqueezeCard } from './SqueezeCard';
import { isAutoRevealed } from './peekUtils';
import './SqueezeHandView.css';

/**
 * Authentic SKM layout: known cards face-up, only the hidden card is squeezable.
 */
export function SqueezeHandView({ cards, peekedMap, active, onCardPeeked, revealAll = false }) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!hand.length) return null;

  const squeezeIndex = hand.findIndex(
    (card, i) =>
      !revealAll &&
      !isAutoRevealed(i, hand.length) &&
      !peekedMap?.[`${i}-${card}`],
  );
  const targetIndex = squeezeIndex >= 0 ? squeezeIndex : hand.length - 1;
  const targetCard = hand[targetIndex];
  const showSqueeze =
    !revealAll &&
    !isAutoRevealed(targetIndex, hand.length) &&
    !peekedMap?.[`${targetIndex}-${targetCard}`];

  return (
    <div className={`skm-hand-view ${hand.length > 2 ? 'is-triple' : ''}`}>
      <div className="skm-hand-known">
        {hand.map((card, i) => {
          if (i === targetIndex && showSqueeze) return null;
          const revealed =
            revealAll ||
            isAutoRevealed(i, hand.length) ||
            Boolean(peekedMap?.[`${i}-${card}`]);
          if (!revealed) return null;
          return (
            <CardFace
              key={`known-${i}-${card}`}
              card={card}
              className={`card-modal ${hand.length > 2 ? 'compact' : ''}`}
            />
          );
        })}
      </div>

      <div className="skm-hand-squeeze">
        {showSqueeze ? (
          <SqueezeCard
            card={targetCard}
            active={active}
            alreadyPeeked={false}
            preferredMode="corner"
            onPeeked={() => onCardPeeked?.(targetIndex, targetCard)}
          />
        ) : (
          <CardFace card={targetCard} className="card-modal" />
        )}
      </div>

      {hand.length === 2 && showSqueeze && (
        <p className="skm-hand-caption">Squeeze the covered card</p>
      )}
    </div>
  );
}
