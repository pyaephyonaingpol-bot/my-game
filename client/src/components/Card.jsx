import { parseCard, suitClass } from './cardUtils';
import './Card.css';

export function CardFace({ card, className = '', style }) {
  const { rank, suit } = parseCard(card);
  return (
    <span className={`card-face ${suitClass(card)} ${className}`} style={style}>
      <span className="card-rank">{rank}</span>
      <span className="card-suit">{suit}</span>
    </span>
  );
}

export function CardBack({ className = '' }) {
  return (
    <span className={`card-face card-back ${className}`} aria-hidden="true">
      <span className="card-back-inner" />
    </span>
  );
}
