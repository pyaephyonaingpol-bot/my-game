const { ShanKoeMeeEngine } = require('./shanKoeMee');
const { PokerEngine } = require('./poker');
const { KoeMeeEngine } = require('./koeMee');
const { LudoEngine } = require('./ludo');

const GAME_TYPES = ['Shan Koe Mee', 'Koe Mee', 'Poker', 'Ludo'];

const DEFAULT_MAX_PLAYERS = {
  'Shan Koe Mee': 4,
  'Koe Mee': 4,
  Poker: 6,
  Ludo: 4,
};

const ENGINE_BY_TYPE = {
  'Shan Koe Mee': ShanKoeMeeEngine,
  'Koe Mee': KoeMeeEngine,
  Poker: PokerEngine,
  Ludo: LudoEngine,
};

function createGameEngine(gameType) {
  const Engine = ENGINE_BY_TYPE[gameType];
  if (!Engine) {
    throw new Error(`Unknown game type: ${gameType}`);
  }
  return new Engine();
}

module.exports = {
  GAME_TYPES,
  DEFAULT_MAX_PLAYERS,
  createGameEngine,
};
