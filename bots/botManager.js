const crypto = require('crypto');

const BOT_ID_PREFIX = 'bot-';
const BOT_NAMES = ['Ace', 'Kitty', 'Moe', 'Lucky', 'Jade'];
const BOT_ACTION_DELAY_MS = 900;

/** roomId -> timeout handles */
const botTimers = new Map();

function isBot(playerId) {
  return typeof playerId === 'string' && playerId.startsWith(BOT_ID_PREFIX);
}

function countHumans(room) {
  let count = 0;
  for (const playerId of room.players.keys()) {
    if (!isBot(playerId)) count += 1;
  }
  return count;
}

function clearBotTimers(room) {
  const timers = botTimers.get(room.id);
  if (!timers) return;
  timers.forEach((timer) => clearTimeout(timer));
  botTimers.delete(room.id);
}

function scheduleBotAction(room, fn, delayMs = BOT_ACTION_DELAY_MS) {
  if (!botTimers.has(room.id)) {
    botTimers.set(room.id, []);
  }
  const timer = setTimeout(() => {
    const list = botTimers.get(room.id);
    if (list) {
      const index = list.indexOf(timer);
      if (index >= 0) list.splice(index, 1);
    }
    fn();
  }, delayMs);
  botTimers.get(room.id).push(timer);
}

function createBotId() {
  return `${BOT_ID_PREFIX}${crypto.randomBytes(4).toString('hex')}`;
}

function addBotToRoom(room) {
  if (room.players.size >= room.maxPlayers) return null;

  const botId = createBotId();
  const nameIndex = room.players.size % BOT_NAMES.length;
  const player = room.engine.createPlayer(botId, `Bot ${BOT_NAMES[nameIndex]}`);
  player.isBot = true;

  room.players.set(botId, player);
  room.seatOrder.push(botId);
  room.engine.onPlayerJoin(room, botId);

  return botId;
}

function fillRoomWithBots(room) {
  const added = [];
  while (room.players.size < room.maxPlayers) {
    const botId = addBotToRoom(room);
    if (!botId) break;
    added.push(botId);
  }
  return added;
}

function dispatchBotAction(room, botId, action, payload, applyEngineResult) {
  if (!room.players.has(botId) || !isBot(botId)) return;

  const fakeSocket = { id: botId };
  let result;
  try {
    result = room.engine.handle(action, { room, socket: fakeSocket, payload });
  } catch (err) {
    console.error(`Bot ${botId} action ${action} threw:`, err);
    return;
  }
  if (result?.error) {
    console.warn(`Bot ${botId} action ${action} failed: ${result.error}`);
    return;
  }

  try {
    applyEngineResult(room, result);
  } catch (err) {
    console.error(`Bot ${botId} apply ${action} failed:`, err);
  }
}

function scheduleBotActions(room, applyEngineResult) {
  if (!room || countHumans(room) === 0) return;

  clearBotTimers(room);

  if (room.gameType === 'Ludo') {
    const turnId = room.game?.turnPlayerId;
    if (turnId && isBot(turnId) && !room.game?.winnerId) {
      scheduleBotAction(room, () => {
        dispatchBotAction(room, turnId, 'roll', {}, applyEngineResult);
      }, 1200);
    }
    return;
  }

  const rules = room.engine.rules || {};
  if (!rules.usesShowdown) return;

  const phase = room.game?.phase;
  const isSkm = room.gameType === 'Shan Koe Mee' || rules.allowsHit;

  if (phase === 'waiting') {
    if (room.dealerId && isBot(room.dealerId) && room.players.size >= 2) {
      scheduleBotAction(room, () => {
        dispatchBotAction(room, room.dealerId, 'startRound', {}, applyEngineResult);
      }, 1500);
    }
    return;
  }

  // Shan Koe Mee: bots Hit/Stay during drawing, then bet + showdown when ready.
  if (isSkm && phase === 'drawing') {
    let delay = 500;
    const { shanKoeMeePoints, isAutoShan } = require('../games/shanKoeMeeHands');

    for (const [playerId] of room.players) {
      if (!isBot(playerId)) continue;
      if (room.game.decisions.get(playerId) !== 'pending') continue;

      const cards = room.game.hands.get(playerId) || [];
      if (cards.length !== 2 || isAutoShan(cards)) continue;

      const points = shanKoeMeePoints(cards);
      // Traditional table strategy: draw on 0–4, stand on 7–9; mid (5–6) stand.
      let action = 'stay';
      if (points <= 4) action = 'hit';
      else if (points >= 7) action = 'stay';
      else action = 'stay';

      scheduleBotAction(
        room,
        () => dispatchBotAction(room, playerId, action, {}, applyEngineResult),
        delay,
      );
      delay += 700;
    }
    return;
  }

  if (phase === 'dealt' || phase === 'ready') {
    let delay = 600;
    const versusBank = Boolean(rules.versusBank) || room.gameType === 'Shan Koe Mee';

    for (const [playerId, player] of room.players) {
      if (!isBot(playerId)) continue;
      // Bank does not wager against itself.
      if (versusBank && playerId === room.dealerId) continue;
      const betCents = room.bets.get(playerId) || 0;
      if (betCents > 0) continue;
      if (player.balanceCents < 1000) continue;

      scheduleBotAction(
        room,
        () => dispatchBotAction(room, playerId, 'bet', { amount: 10 }, applyEngineResult),
        delay,
      );
      delay += 800;
    }

    scheduleBotAction(
      room,
      () => {
        const currentPhase = room.game?.phase;
        if (currentPhase !== 'dealt' && currentPhase !== 'ready') return;
        if (!isBot(room.dealerId)) return;

        const hasPlayerBet = [...room.bets.entries()].some(
          ([id, cents]) => id !== room.dealerId && cents > 0,
        );
        if (!hasPlayerBet && room.potCents <= 0) return;

        dispatchBotAction(room, room.dealerId, 'showdown', {}, applyEngineResult);
      },
      delay + 400,
    );
  }
}

function onHumanJoinedRoom(room, applyEngineResult) {
  fillRoomWithBots(room);
  scheduleBotActions(room, applyEngineResult);
}

function onRoomDestroyed(room) {
  clearBotTimers(room);
}

module.exports = {
  BOT_ID_PREFIX,
  isBot,
  countHumans,
  clearBotTimers,
  fillRoomWithBots,
  onHumanJoinedRoom,
  onRoomDestroyed,
  scheduleBotActions,
};
