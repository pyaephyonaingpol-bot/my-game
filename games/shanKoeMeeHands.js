const { isPictureCard } = require('./cards');

/** In Shan Koe Mee, 9 is the strongest rank, then 8 … 2, Ace, then face cards. */
const RANK_STRENGTH = {
  9: 13,
  8: 12,
  7: 11,
  6: 10,
  5: 9,
  4: 8,
  3: 7,
  2: 6,
  A: 5,
  K: 4,
  Q: 3,
  J: 2,
  10: 1,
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

function evaluateShanKoeMeeHand(cards) {
  if (!Array.isArray(cards) || cards.length !== 3) {
    throw new Error('Shan Koe Mee hands must contain exactly 3 cards.');
  }

  const points = shanKoeMeePoints(cards);
  const rankCounts = new Map();
  for (const card of cards) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) || 0) + 1);
  }

  const sortedStrength = cards
    .map((card) => RANK_STRENGTH[card.rank])
    .sort((a, b) => b - a);

  let tripsRank = null;
  let pairRank = null;
  for (const [rank, count] of rankCounts) {
    if (count === 3) tripsRank = rank;
    if (count === 2) pairRank = rank;
  }

  if (tripsRank) {
    return {
      category: 4,
      label: `Three ${tripsRank}s`,
      points,
      key: [4, RANK_STRENGTH[tripsRank], points, ...sortedStrength],
    };
  }

  const allPictures = cards.every((card) => isPictureCard(card.rank));
  if (allPictures) {
    return {
      category: 3,
      label: 'Three pictures',
      points,
      key: [3, points, ...sortedStrength],
    };
  }

  if (pairRank) {
    const kicker = cards.find((card) => card.rank !== pairRank);
    return {
      category: 2,
      label: `Pair of ${pairRank}s`,
      points,
      key: [2, RANK_STRENGTH[pairRank], RANK_STRENGTH[kicker.rank], points, ...sortedStrength],
    };
  }

  return {
    category: 1,
    label: `${points} points`,
    points,
    key: [1, points, ...sortedStrength],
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
  RANK_STRENGTH,
};
