import { parseCard, suitClass } from './cardUtils';
import { SuitIcon } from './SuitIcon';
import './Card.css';

function CardCorner({ rank, suit, inverted = false }) {
  return (
    <span className={`card-corner ${inverted ? 'card-corner-br' : 'card-corner-tl'}`}>
      <span className="card-rank">{rank}</span>
      <SuitIcon suit={suit} className="card-suit-icon" size={14} />
    </span>
  );
}

export function CardFace({ card, className = '', style, size = 'default' }) {
  if (!card || card === 'back') return null;
  const { rank, suit } = parseCard(card);

  return (
    <span
      className={[
        'card-face',
        suitClass(card),
        size !== 'default' ? `card-${size}` : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
    >
      <CardCorner rank={rank} suit={suit} />
      <span className="card-pip" aria-hidden="true">
        <SuitIcon suit={suit} className="card-pip-icon" size={size === 'squeeze' ? 52 : 36} />
      </span>
      <CardCorner rank={rank} suit={suit} inverted />
    </span>
  );
}

export function CardBack({
  className = '',
  style,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  role,
  tabIndex,
  'aria-label': ariaLabel,
}) {
  return (
    <span
      className={`card-face card-back ${className}`}
      style={style}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      role={role}
      tabIndex={tabIndex}
      aria-label={ariaLabel}
      aria-hidden={onClick || onPointerDown ? undefined : 'true'}
    >
      <span className="card-back-pattern" />
      <span className="card-back-emblem" aria-hidden="true" />
    </span>
  );
}
