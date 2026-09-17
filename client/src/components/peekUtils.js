/** No card is auto-revealed — both dealt cards start face-down in a stuck stack. */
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
 * Every dealt card (1st, then 2nd, then 3rd after Hit) must be uncovered in order.
 * Hit / Finish unlock only after the current stack is fully peeked.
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

export const SKM_FINISH_SECONDS = 20;

/**
 * 20s countdown only after the 3rd card is peeked (dismiss the modal).
 * Two-card natural 8/9 is auto-win only if the player presses Finish — never on a timer.
 */
export function shouldStartFinishTimer({ fullyPeeked, cardCount, decision }) {
  if (!fullyPeeked) return false;
  if (decision === 'stay' || decision === 'forfeit') return false;
  return cardCount >= 3;
}
