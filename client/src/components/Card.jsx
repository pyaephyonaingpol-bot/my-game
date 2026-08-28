import { parseCard, suitClass } from './cardUtils';
import './Card.css';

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
      <span className="card-corner card-corner-tl">
        <span className="card-rank">{rank}</span>
        <span className="card-suit">{suit}</span>
      </span>
      <span className="card-pip" aria-hidden="true">
        {suit}
      </span>
      <span className="card-corner card-corner-br">
        <span className="card-rank">{rank}</span>
        <span className="card-suit">{suit}</span>
      </span>
    </span>
  );
}

export function CardBack({
  className = '',
  style,
  onClick,
  onPointerUp,
  role,
  tabIndex,
  'aria-label': ariaLabel,
}) {
  return (
    <span
      className={`card-face card-back ${className}`}
      style={style}
      onClick={onClick}
      onPointerUp={onPointerUp}
      role={role}
      tabIndex={tabIndex}
      aria-label={ariaLabel}
      aria-hidden={onClick ? undefined : 'true'}
    >
      <span className="card-back-inner" />
    </span>
  );
}
