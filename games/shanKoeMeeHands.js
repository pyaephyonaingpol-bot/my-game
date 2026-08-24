const { isFaceCard, isPictureCard } = require('./cards');

/**
 * Shan Koe Mee hand ranking (3-card showdown):
 * 1. Three of a kind (Tong) — highest
 * 2. Points 9 … 0 (sum of pip values mod 10)
 * 3. Tie-break: highest card, then suit ♠ > ♥ > ♦ > ♣
 *
 * Pip values: A=1, 2–9=face, 10/J/Q/K=0
 */

const SUIT_STRENGTH = { s: 4, h: 3, d: 2, c: 1 };

/** Tie-break rank order: A highest, then K … 2 (standard SKM letter order). */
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

function evaluateShanKoeMeeHand(cards) {
  if (!Array.isArray(cards) || cards.length !== 3) {
    throw new Error('Shan Koe Mee hands must contain exactly 3 cards.');
  }

  const points = shanKoeMeePoints(cards);
  const rankCounts = new Map();
  for (const card of cards) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) || 0) + 1);
  }

  let tripsRank = null;
  for (const [rank, count] of rankCounts) {
    if (count === 3) tripsRank = rank;
  }

  const tiebreak = sortedTiebreakKeys(cards);

  // Tong (three of a kind) beats all point hands.
  if (tripsRank) {
    return {
      category: 3,
      label: `Tong · Three ${tripsRank}s`,
      points,
      key: [3, TIEBREAK_RANK[tripsRank], ...tiebreak],
    };
  }

  // Three face cards (J/Q/K) — traditional "Shan" special, still below Tong.
  const allFaces = cards.every((card) => isFaceCard(card.rank));
  if (allFaces) {
    return {
      category: 2,
      label: 'Shan · Three faces',
      points,
      key: [2, points, ...tiebreak],
    };
  }

  // Normal point hand: 9 is best, 0 is worst.
  return {
    category: 1,
    label: `${points} points`,
    points,
    key: [1, points, ...tiebreak],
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
    if (!Array.isArray(entry.cards) || entry.cards.length !== 3) {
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

module.exports = {
  shanKoeMeePoints,
  evaluateShanKoeMeeHand,
  compareShanKoeMeeHands,
  findShanKoeMeeWinners,
  TIEBREAK_RANK,
  SUIT_STRENGTH,
};
