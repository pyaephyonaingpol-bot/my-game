const { CardShowdownEngine } = require('./cardShowdownEngine');
const { evaluateKoeMeeHand, findKoeMeeWinners } = require('./koeMeeHands');

class KoeMeeEngine extends CardShowdownEngine {
  constructor() {
    super('Koe Mee', {
      cardsPerPlayer: 3,
      evaluateHand: evaluateKoeMeeHand,
      findWinners: findKoeMeeWinners,
    });
  }
}

module.exports = { KoeMeeEngine };
