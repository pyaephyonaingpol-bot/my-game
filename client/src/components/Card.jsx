import { parseCard, suitClass } from './cardUtils';

export function CardFace({ card, className = '' }) {
  const { rank, suit } = parseCard(card);
  return (
    <span className={`card-face ${suitClass(card)} ${className}`}>
      <span className="card-rank">{rank}</span>
      <span className="card-suit">{suit}</span>
    </span>
  );
}

export function CardBack({ className = '' }) {
  return <span className={`card-face card-back ${className}`} />;
}
