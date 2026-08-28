export function suitClass(cardText) {
  if (!cardText) return '';
  if (cardText.includes('♥') || cardText.includes('♦')) return 'red';
  return 'black';
}

export function parseCard(cardText) {
  if (!cardText || typeof cardText !== 'string') {
    return { rank: '?', suit: '' };
  }
  const rank = cardText.replace(/[♠♥♦♣]/g, '');
  const suit = cardText.replace(rank, '');
  return { rank, suit };
}
