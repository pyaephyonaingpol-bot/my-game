import { CardFace } from './Card';
import { SqueezeCard } from './SqueezeCard';
import { isAutoRevealed } from './peekUtils';
import './SqueezeHandView.css';

/**
 * Authentic SKM layout: known cards face-up, only the hidden card is squeezable.
 */
export function SqueezeHandView({ cards, peekedMap, active, onCardPeeked }) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!hand.length) return null;

  const squeezeIndex = hand.findIndex(
    (card, i) => !isAutoRevealed(i, hand.length) && !peekedMap?.[`${i}-${card}`],
  );
  const targetIndex = squeezeIndex >= 0 ? squeezeIndex : hand.length - 1;
  const targetCard = hand[targetIndex];

  return (
    <div className={`skm-hand-view ${hand.length > 2 ? 'is-triple' : ''}`}>
      <div className="skm-hand-known">
        {hand.map((card, i) => {
          if (i === targetIndex && !isAutoRevealed(i, hand.length)) return null;
          const revealed = isAutoRevealed(i, hand.length) || Boolean(peekedMap?.[`${i}-${card}`]);
          if (!revealed) return null;
          return (
            <CardFace
              key={`known-${i}-${card}`}
              card={card}
              className={`skm-modal-face ${hand.length > 2 ? 'compact' : ''}`}
            />
          );
        })}
      </div>

      <div className="skm-hand-squeeze">
        {!isAutoRevealed(targetIndex, hand.length) &&
        !peekedMap?.[`${targetIndex}-${targetCard}`] ? (
          <SqueezeCard
            card={targetCard}
            active={active}
            alreadyPeeked={false}
            preferredMode="corner"
            onPeeked={() => onCardPeeked?.(targetIndex, targetCard)}
          />
        ) : (
          <CardFace card={targetCard} className="skm-modal-face" />
        )}
      </div>

      {hand.length === 2 && !peekedMap?.[`${targetIndex}-${targetCard}`] && (
        <p className="skm-hand-caption">Squeeze the covered card</p>
      )}
    </div>
  );
}
