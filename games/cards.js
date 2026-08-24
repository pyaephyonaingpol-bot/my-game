const crypto = require('crypto');

const SUITS = ['s', 'h', 'd', 'c'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' };

/** Standard poker rank values (Ace high). */
const POKER_RANK_VALUE = {
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, code: `${rank}${suit}` });
    }
  }
  return deck;
}

function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function formatCard(card) {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`;
}

function isFaceCard(rank) {
  return rank === 'J' || rank === 'Q' || rank === 'K';
}

function isPictureCard(rank) {
  return isFaceCard(rank) || rank === '10';
}

module.exports = {
  SUITS,
  RANKS,
  SUIT_SYMBOL,
  POKER_RANK_VALUE,
  createDeck,
  shuffle,
  formatCard,
  isFaceCard,
  isPictureCard,
};
