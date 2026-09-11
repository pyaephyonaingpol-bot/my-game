/** No card is auto-revealed — every card needs its AssistiveTouch cover dragged off-screen. */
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
 * Every dealt card (1st, 2nd, and 3rd) must be manually uncovered.
 * Decisions unlock only after all current cards are peeked.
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
