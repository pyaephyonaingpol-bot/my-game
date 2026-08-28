/** First dealt card is always face-up in authentic Shan Koe Mee. */
export function isAutoRevealed(cardIndex, handLength) {
  if (handLength === 2) return cardIndex === 0;
  if (handLength === 3) return cardIndex <= 1;
  return cardIndex === 0;
}

export function peekKey(seatIndex, cardIndex, card) {
  return `${seatIndex}-${cardIndex}-${card}`;
}

export function cardNeedsPeek(seatIndex, cardIndex, card, handLength, peekedMap) {
  if (isAutoRevealed(cardIndex, handLength)) return false;
  return !peekedMap[peekKey(seatIndex, cardIndex, card)];
}

export function handNeedsPeek(seatIndex, cards, peekedMap) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  return hand.some((card, i) => cardNeedsPeek(seatIndex, i, card, hand.length, peekedMap));
}

export function isHandFullyPeeked(seatIndex, cards, peekedMap) {
  if (seatIndex == null) return false;
  return !handNeedsPeek(seatIndex, cards, peekedMap);
}
