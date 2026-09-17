/** First dealt card is face-up by default; later cards need line-by-line squeeze. */
export function isAutoRevealed(cardIndex, _handLength) {
  return cardIndex === 0;
}

export function peekKey(seatIndex, cardIndex, card) {
  return `${seatIndex}-${cardIndex}-${card}`;
}

export function cardNeedsPeek(seatIndex, cardIndex, card, handLength, peekedMap) {
  if (isAutoRevealed(cardIndex, handLength)) return false;
  return !peekedMap[peekKey(seatIndex, cardIndex, card)];
}

/**
 * Interactive cards (2nd, 3rd) must be squeezed before decisions unlock.
 * Card 0 is always treated as already revealed.
 */
export function handNeedsPeek(seatIndex, cards, peekedMap) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!hand.length || seatIndex == null) return true;

  for (let i = 0; i < hand.length; i += 1) {
    if (cardNeedsPeek(seatIndex, i, hand[i], hand.length, peekedMap)) return true;
  }
  return false;
}

export function isHandFullyPeeked(seatIndex, cards, peekedMap) {
  if (seatIndex == null) return false;
  return !handNeedsPeek(seatIndex, cards, peekedMap);
}

export function isTopLeftUnlocked(seatIndex, cards, peekedMap) {
  return isHandFullyPeeked(seatIndex, cards, peekedMap);
}
