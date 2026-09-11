/** No card is auto-revealed — the player must drag the AssistiveTouch top card. */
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
 * Decision unlock after the 2nd (top AssistiveTouch) card has been dragged.
 * With 3 cards, the 3rd must also be peeked.
 */
export function handNeedsPeek(seatIndex, cards, peekedMap) {
  const hand = Array.isArray(cards) ? cards.filter((c) => c && c !== 'back') : [];
  if (!hand.length || seatIndex == null) return true;

  if (hand.length === 1) {
    return cardNeedsPeek(seatIndex, 0, hand[0], hand.length, peekedMap);
  }

  if (hand.length === 2) {
    return cardNeedsPeek(seatIndex, 1, hand[1], hand.length, peekedMap);
  }

  return (
    cardNeedsPeek(seatIndex, 1, hand[1], hand.length, peekedMap) ||
    cardNeedsPeek(seatIndex, 2, hand[2], hand.length, peekedMap)
  );
}

export function isHandFullyPeeked(seatIndex, cards, peekedMap) {
  if (seatIndex == null) return false;
  return !handNeedsPeek(seatIndex, cards, peekedMap);
}

export function isTopLeftUnlocked(seatIndex, cards, peekedMap) {
  return isHandFullyPeeked(seatIndex, cards, peekedMap);
}
