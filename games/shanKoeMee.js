const { CardShowdownEngine } = require('./cardShowdownEngine');
const { evaluateShanKoeMeeHand, findShanKoeMeeWinners } = require('./shanKoeMeeHands');

class ShanKoeMeeEngine extends CardShowdownEngine {
  constructor() {
    super('Shan Koe Mee', {
      cardsPerPlayer: 3,
      evaluateHand: evaluateShanKoeMeeHand,
      findWinners: findShanKoeMeeWinners,
    });
  }
}

module.exports = { ShanKoeMeeEngine };
