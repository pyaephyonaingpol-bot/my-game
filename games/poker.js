const { CardBankerEngine } = require('./cardBankerEngine');

class PokerEngine extends CardBankerEngine {
  constructor() {
    super('Poker');
  }
}

module.exports = { PokerEngine };
