/** No card is auto-revealed — both start face-down in the assistive stack. */
export function isAutoRevealed(_cardIndex, _handLength) {
  return false;
}

export function peekKey(seatIndex, cardIndex, card) {
  return `${seatIndex}-${cardIndex}-${card}`;
}

export function cardNeedsPeek(seatIndex, cardIndex, card, handLength, peekedMap) {
  if (isAutoRevealed(cardIndex, handLength)) return false;
  return !peekedMap[peekKey(seatIndex, cardIndex, card)];
}

/**
 * Decision unlock: for a 2-card stack, only the top card (index 0) must be
 * corner-peeked. Extra cards (3rd card after Hit) must also be peeked.
 */
export function handNeedsPeek(seatIndex, cards, peekedMap) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!hand.length || seatIndex == null) return true;

  if (hand.length === 2) {
    return cardNeedsPeek(seatIndex, 0, hand[0], hand.length, peekedMap);
  }

  return hand.some((card, i) => cardNeedsPeek(seatIndex, i, card, hand.length, peekedMap));
}

export function isHandFullyPeeked(seatIndex, cards, peekedMap) {
  if (seatIndex == null) return false;
  return !handNeedsPeek(seatIndex, cards, peekedMap);
}

/** True once the top-left rank of the top card has been revealed. */
export function isTopLeftUnlocked(seatIndex, cards, peekedMap) {
  return isHandFullyPeeked(seatIndex, cards, peekedMap);
}
