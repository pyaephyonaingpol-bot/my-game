const { CardShowdownEngine } = require('./cardShowdownEngine');
const { evaluatePokerHand, findPokerWinners } = require('./pokerHands');

class PokerEngine extends CardShowdownEngine {
  constructor() {
    super('Poker', {
      cardsPerPlayer: 5,
      evaluateHand: evaluatePokerHand,
      findWinners: findPokerWinners,
    });
  }
}

module.exports = { PokerEngine };
