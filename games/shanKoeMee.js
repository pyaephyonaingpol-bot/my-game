const { CardBankerEngine } = require('./cardBankerEngine');

class ShanKoeMeeEngine extends CardBankerEngine {
  constructor() {
    super('Shan Koe Mee');
  }
}

module.exports = { ShanKoeMeeEngine };
