const { POKER_RANK_VALUE } = require('./cards');

function rankValue(rank) {
  return POKER_RANK_VALUE[rank];
}

function sortedValues(cards) {
  return cards.map((card) => rankValue(card.rank)).sort((a, b) => b - a);
}

function isStraight(values) {
  const unique = [...new Set(values)].sort((a, b) => a - b);
  if (unique.length !== 5) return false;

  const isRegular =
    unique[4] - unique[0] === 4 &&
    unique[1] - unique[0] === 1 &&
    unique[2] - unique[1] === 1 &&
    unique[3] - unique[2] === 1;

  const isWheel =
    unique[0] === 2 &&
    unique[1] === 3 &&
    unique[2] === 4 &&
    unique[3] === 5 &&
    unique[4] === 14;

  return isRegular || isWheel;
}

function straightHigh(values) {
  const unique = [...new Set(values)].sort((a, b) => a - b);
  if (
    unique.length === 5 &&
    unique[0] === 2 &&
    unique[1] === 3 &&
    unique[2] === 4 &&
    unique[3] === 5 &&
    unique[4] === 14
  ) {
    return 5;
  }
  return unique[unique.length - 1];
}

function evaluatePokerHand(cards) {
  if (!Array.isArray(cards) || cards.length !== 5) {
    throw new Error('Poker hands must contain exactly 5 cards.');
  }

  const values = sortedValues(cards);
  const rankCounts = new Map();
  for (const card of cards) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) || 0) + 1);
  }

  const counts = Array.from(rankCounts.values()).sort((a, b) => b - a);
  const suits = new Set(cards.map((card) => card.suit));
  const isFlush = suits.size === 1;
  const isStraightHand = isStraight(values);

  if (isFlush && isStraightHand) {
    const high = straightHigh(values);
    const isRoyal = high === 14 && values.includes(14) && values.includes(13);
    return {
      category: 8,
      label: isRoyal ? 'Royal flush' : 'Straight flush',
      points: null,
      key: [8, high],
    };
  }

  if (counts[0] === 4) {
    const quadRank = [...rankCounts.entries()].find(([, c]) => c === 4)[0];
    const kicker = [...rankCounts.entries()].find(([, c]) => c === 1)[0];
    return {
      category: 7,
      label: `Four of a kind (${quadRank}s)`,
      points: null,
      key: [7, rankValue(quadRank), rankValue(kicker)],
    };
  }

  if (counts[0] === 3 && counts[1] === 2) {
    const tripRank = [...rankCounts.entries()].find(([, c]) => c === 3)[0];
    const pairRank = [...rankCounts.entries()].find(([, c]) => c === 2)[0];
    return {
      category: 6,
      label: `Full house (${tripRank}s over ${pairRank}s)`,
      points: null,
      key: [6, rankValue(tripRank), rankValue(pairRank)],
    };
  }

  if (isFlush) {
    return {
      category: 5,
      label: 'Flush',
      points: null,
      key: [5, ...values],
    };
  }

  if (isStraightHand) {
    const high = straightHigh(values);
    return {
      category: 4,
      label: 'Straight',
      points: null,
      key: [4, high],
    };
  }

  if (counts[0] === 3) {
    const tripRank = [...rankCounts.entries()].find(([, c]) => c === 3)[0];
    const kickers = values.filter((v) => v !== rankValue(tripRank));
    return {
      category: 3,
      label: `Three of a kind (${tripRank}s)`,
      points: null,
      key: [3, rankValue(tripRank), ...kickers],
    };
  }

  if (counts[0] === 2 && counts[1] === 2) {
    const pairs = [...rankCounts.entries()]
      .filter(([, c]) => c === 2)
      .map(([rank]) => rankValue(rank))
      .sort((a, b) => b - a);
    const kicker = values.find((v) => v !== pairs[0] && v !== pairs[1]);
    return {
      category: 2,
      label: `Two pair`,
      points: null,
      key: [2, pairs[0], pairs[1], kicker],
    };
  }

  if (counts[0] === 2) {
    const pairRank = [...rankCounts.entries()].find(([, c]) => c === 2)[0];
    const kickers = values.filter((v) => v !== rankValue(pairRank));
    return {
      category: 1,
      label: `Pair of ${pairRank}s`,
      points: null,
      key: [1, rankValue(pairRank), ...kickers],
    };
  }

  const highCardRank = [...cards].sort((a, b) => rankValue(b.rank) - rankValue(a.rank))[0].rank;

  return {
    category: 0,
    label: `High card (${highCardRank})`,
    points: null,
    key: [0, ...values],
  };
}

function comparePokerHands(left, right) {
  const leftEval = left.key ? left : evaluatePokerHand(left);
  const rightEval = right.key ? right : evaluatePokerHand(right);
  const length = Math.max(leftEval.key.length, rightEval.key.length);

  for (let i = 0; i < length; i += 1) {
    const diff = (leftEval.key[i] || 0) - (rightEval.key[i] || 0);
    if (diff !== 0) return diff;
  }

  return 0;
}

function findPokerWinners(playerHands) {
  let best = [];
  let bestEval = null;

  for (const entry of playerHands) {
    const evaluated = {
      ...entry,
      evaluation: evaluatePokerHand(entry.cards),
    };

    if (!bestEval || comparePokerHands(evaluated.evaluation, bestEval) > 0) {
      best = [evaluated];
      bestEval = evaluated.evaluation;
    } else if (comparePokerHands(evaluated.evaluation, bestEval) === 0) {
      best.push(evaluated);
    }
  }

  return best;
}

/** All k-length combinations from arr (order preserved within each combo). */
function combinations(arr, k) {
  const out = [];
  const n = arr.length;
  if (k > n || k <= 0) return out;
  const idx = Array.from({ length: k }, (_, i) => i);
  for (;;) {
    out.push(idx.map((i) => arr[i]));
    let i = k - 1;
    while (i >= 0 && idx[i] === i + n - k) i -= 1;
    if (i < 0) break;
    idx[i] += 1;
    for (let j = i + 1; j < k; j += 1) idx[j] = idx[j - 1] + 1;
  }
  return out;
}

/** Best 5-card poker hand from 5–7 cards (Texas Hold'em). */
function evaluateBestPokerHand(cards) {
  if (!Array.isArray(cards) || cards.length < 5) {
    throw new Error('Need at least 5 cards to evaluate a poker hand.');
  }
  if (cards.length === 5) return evaluatePokerHand(cards);

  let best = null;
  for (const five of combinations(cards, 5)) {
    const ev = evaluatePokerHand(five);
    if (!best || comparePokerHands(ev, best) > 0) best = ev;
  }
  return best;
}

function findHoldemWinners(playerHands) {
  let best = [];
  let bestEval = null;

  for (const entry of playerHands) {
    const evaluation = evaluateBestPokerHand(entry.cards);
    const evaluated = { ...entry, evaluation };

    if (!bestEval || comparePokerHands(evaluation, bestEval) > 0) {
      best = [evaluated];
      bestEval = evaluation;
    } else if (comparePokerHands(evaluation, bestEval) === 0) {
      best.push(evaluated);
    }
  }

  return best;
}

module.exports = {
  evaluatePokerHand,
  evaluateBestPokerHand,
  comparePokerHands,
  findPokerWinners,
  findHoldemWinners,
  combinations,
};
