const { isFaceCard, isPictureCard } = require('./cards');

/**
 * Traditional Myanmar Shan Koe Mee scoring (2 or 3 cards).
 *
 * Pip: A=1, 2–9=face, 10/J/Q/K=0. Score = sum % 10 (last digit).
 *
 * Rank order (high → low):
 * 1. Tong (three of a kind) — ×5
 * 2. AutoShan / Koe — natural 8 or 9 on exactly 2 cards — ×5 on Auto 9/8 payouts in many houses
 * 3. Three faces (J/Q/K) — “Shan”
 * 4. Point hands 9 → 0
 *
 * Tie-breaks: fewer cards win; then highest card; then suit ♠ > ♥ > ♦ > ♣.
 * Flush multipliers (same suit) are reported for payout display.
 */

const SUIT_STRENGTH = { s: 4, h: 3, d: 2, c: 1 };

const TIEBREAK_RANK = {
  A: 14,
  K: 13,
  Q: 12,
  J: 11,
  10: 10,
  9: 9,
  8: 8,
  7: 7,
  6: 6,
  5: 5,
  4: 4,
  3: 3,
  2: 2,
};

function pipValue(rank) {
  if (rank === 'A') return 1;
  if (isPictureCard(rank)) return 0;
  return Number(rank);
}

function shanKoeMeePoints(cards) {
  const sum = cards.reduce((total, card) => total + pipValue(card.rank), 0);
  return sum % 10;
}

function cardTiebreakKey(card) {
  return [TIEBREAK_RANK[card.rank] || 0, SUIT_STRENGTH[card.suit] || 0];
}

function sortedTiebreakKeys(cards) {
  return [...cards]
    .map(cardTiebreakKey)
    .sort((a, b) => {
      if (b[0] !== a[0]) return b[0] - a[0];
      return b[1] - a[1];
    })
    .flat();
}

function sameSuitCount(cards) {
  if (!cards.length) return 0;
  const suit = cards[0].suit;
  return cards.every((card) => card.suit === suit) ? cards.length : 0;
}

function isAutoShan(cards) {
  if (!Array.isArray(cards) || cards.length !== 2) return false;
  const points = shanKoeMeePoints(cards);
  return points === 8 || points === 9;
}

function evaluateShanKoeMeeHand(cards) {
  if (!Array.isArray(cards) || (cards.length !== 2 && cards.length !== 3)) {
    throw new Error('Shan Koe Mee hands must contain 2 or 3 cards.');
  }

  const points = shanKoeMeePoints(cards);
  const cardCount = cards.length;
  const tiebreak = sortedTiebreakKeys(cards);
  // Fewer cards rank higher on ties → invert count in key.
  const fewerCardsScore = 4 - cardCount;

  const rankCounts = new Map();
  for (const card of cards) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) || 0) + 1);
  }

  let tripsRank = null;
  for (const [rank, count] of rankCounts) {
    if (count === 3) tripsRank = rank;
  }

  const flushCards = sameSuitCount(cards);
  let multiplier = 1;
  if (tripsRank) multiplier = 5;
  else if (flushCards === 3) multiplier = 3;
  else if (cards.length >= 2 && cards[0].suit === cards[1].suit) multiplier = 2;

  // Tong — three of a kind
  if (tripsRank) {
    return {
      category: 5,
      label: `Tong · Three ${tripsRank}s`,
      points,
      cardCount,
      autoShan: false,
      multiplier,
      key: [5, TIEBREAK_RANK[tripsRank], fewerCardsScore, ...tiebreak],
    };
  }

  // AutoShan / Koe — natural 8 or 9 with exactly 2 cards
  if (isAutoShan(cards)) {
    const koeLabel = points === 9 ? 'Koe Mee · Auto 9' : 'AutoShan · Auto 8';
    return {
      category: 4,
      label: koeLabel,
      points,
      cardCount,
      autoShan: true,
      multiplier: 5,
      key: [4, points, fewerCardsScore, ...tiebreak],
    };
  }

  // Three face cards (J/Q/K)
  if (cardCount === 3 && cards.every((card) => isFaceCard(card.rank))) {
    return {
      category: 3,
      label: 'Shan · Three faces',
      points,
      cardCount,
      autoShan: false,
      multiplier: flushCards === 3 ? 3 : 1,
      key: [3, points, fewerCardsScore, ...tiebreak],
    };
  }

  // Point hand — 9 best, 0 worst
  let label = `${points} points`;
  if (points === 9) label = '9 points · Koe';
  if (flushCards === 3) label = `${label} · flush`;
  else if (multiplier === 2) label = `${label} · suited`;

  return {
    category: 1,
    label,
    points,
    cardCount,
    autoShan: false,
    multiplier,
    key: [1, points, fewerCardsScore, ...tiebreak],
  };
}

function compareShanKoeMeeHands(left, right) {
  const leftEval = left.key ? left : evaluateShanKoeMeeHand(left);
  const rightEval = right.key ? right : evaluateShanKoeMeeHand(right);
  const length = Math.max(leftEval.key.length, rightEval.key.length);

  for (let i = 0; i < length; i += 1) {
    const diff = (leftEval.key[i] || 0) - (rightEval.key[i] || 0);
    if (diff !== 0) return diff;
  }

  return 0;
}

function findShanKoeMeeWinners(playerHands) {
  let best = [];
  let bestEval = null;

  for (const entry of playerHands) {
    if (!Array.isArray(entry.cards) || entry.cards.length < 2 || entry.cards.length > 3) {
      continue;
    }

    const evaluated = {
      ...entry,
      evaluation: evaluateShanKoeMeeHand(entry.cards),
    };

    if (!bestEval || compareShanKoeMeeHands(evaluated.evaluation, bestEval) > 0) {
      best = [evaluated];
      bestEval = evaluated.evaluation;
    } else if (compareShanKoeMeeHands(evaluated.evaluation, bestEval) === 0) {
      best.push(evaluated);
    }
  }

  return best;
}

/**
 * Compare one player hand against the bank.
 * Returns { result: 'player'|'bank'|'tie', comparison } where comparison is
 * positive if player wins, negative if bank wins.
 * Traditional house rule: ties go to the Bank.
 */
function comparePlayerVsBank(playerCards, bankCards) {
  const playerEval = evaluateShanKoeMeeHand(playerCards);
  const bankEval = evaluateShanKoeMeeHand(bankCards);
  const comparison = compareShanKoeMeeHands(playerEval, bankEval);

  let result = 'tie';
  if (comparison > 0) result = 'player';
  else if (comparison < 0) result = 'bank';

  return {
    result,
    comparison,
    playerEval,
    bankEval,
    // Tie pays the bank (house edge).
    winner: result === 'player' ? 'player' : 'bank',
  };
}

module.exports = {
  shanKoeMeePoints,
  evaluateShanKoeMeeHand,
  compareShanKoeMeeHands,
  findShanKoeMeeWinners,
  comparePlayerVsBank,
  isAutoShan,
  TIEBREAK_RANK,
  SUIT_STRENGTH,
};
