const http = require('http');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { GAME_TYPES, DEFAULT_MAX_PLAYERS, createGameEngine } = require('./games');
const { occupiedSeats } = require('./games/GameEngine');
const {
  isBot,
  countHumans,
  onHumanJoinedRoom,
  onRoomDestroyed,
  scheduleBotActions,
} = require('./bots/botManager');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';
const MIN_PLAYERS = 2;
const MAX_PLAYERS_CAP = 10;

app.use(cors());
app.use(express.json());

require('./wallet/http').mount(app);

app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Multiplayer game platform server is running' });
});

app.get('/games', (req, res) => {
  res.json({ gameTypes: GAME_TYPES });
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

/** @type {Map<string, object>} */
const rooms = new Map();

/** socket.id -> roomId */
const playerRoom = new Map();

/** stale socket.id -> { roomId, playerName, at } while seat is held for reconnect */
const disconnectedPlayers = new Map();

/** playerId -> grace-period timeout */
const reconnectTimers = new Map();

const RECONNECT_GRACE_MS = 5 * 60 * 1000;

function isSocketConnected(playerId) {
  return Boolean(io.sockets.sockets.get(playerId));
}

function migratePlayerSocket(room, oldId, newId) {
  if (!room || oldId === newId || !room.players.has(oldId)) return false;

  const player = room.players.get(oldId);
  room.players.delete(oldId);
  room.players.set(newId, { ...player, id: newId });

  room.seatOrder = room.seatOrder.map((id) => (id === oldId ? newId : id));

  if (Array.isArray(room.seatSlots)) {
    for (let i = 0; i < room.seatSlots.length; i += 1) {
      if (room.seatSlots[i] === oldId) room.seatSlots[i] = newId;
    }
  }

  if (room.hostId === oldId) room.hostId = newId;
  if (room.dealerId === oldId) room.dealerId = newId;

  if (room.bets?.has(oldId)) {
    room.bets.set(newId, room.bets.get(oldId));
    room.bets.delete(oldId);
  }

  const game = room.game || {};
  if (game.hands?.has(oldId)) {
    game.hands.set(newId, game.hands.get(oldId));
    game.hands.delete(oldId);
  }
  if (game.decisions?.has(oldId)) {
    game.decisions.set(newId, game.decisions.get(oldId));
    game.decisions.delete(oldId);
  }
  if (game.positions?.has(oldId)) {
    game.positions.set(newId, game.positions.get(oldId));
    game.positions.delete(oldId);
  }
  if (game.turnPlayerId === oldId) game.turnPlayerId = newId;

  return true;
}

function findDisconnectedSeat(room, playerName) {
  for (const [playerId, player] of room.players) {
    if (isBot(playerId)) continue;
    if (player.name !== playerName) continue;
    if (!isSocketConnected(playerId)) return playerId;
  }
  return null;
}

function removePlayerFromRoom(room, playerId, { notifySocket } = {}) {
  if (!room) return { roomDeleted: true };

  room.engine.onPlayerLeave(room, playerId);
  room.players.delete(playerId);
  room.seatOrder = room.seatOrder.filter((id) => id !== playerId);
  disconnectedPlayers.delete(playerId);

  if (room.players.size === 0) {
    onRoomDestroyed(room);
    rooms.delete(room.id);
    if (notifySocket) {
      notifySocket.emit('room:left', { roomId: room.id, occupancy: '0/0' });
    }
    broadcastRooms();
    return { roomId: room.id, roomDeleted: true };
  }

  if (countHumans(room) === 0) {
    onRoomDestroyed(room);
    rooms.delete(room.id);
    if (notifySocket) {
      notifySocket.emit('room:left', { roomId: room.id, occupancy: '0/0' });
    }
    broadcastRooms();
    return { roomId: room.id, roomDeleted: true };
  }

  if (room.hostId === playerId) {
    room.hostId = occupiedSeats(room)[0] || room.players.keys().next().value;
  }

  const snapshot = publicRoom(room);
  io.to(room.id).emit('room:playerLeft', {
    playerId,
    occupancy: snapshot.occupancy,
    room: snapshot,
  });
  emitRoomState(room);
  if (notifySocket) {
    notifySocket.emit('room:left', {
      roomId: room.id,
      occupancy: snapshot.occupancy,
    });
  }
  broadcastRooms();
  return { roomId: room.id, roomDeleted: false };
}

function clearReconnectGrace(playerId) {
  const timer = reconnectTimers.get(playerId);
  if (timer) {
    clearTimeout(timer);
    reconnectTimers.delete(playerId);
  }
  disconnectedPlayers.delete(playerId);
}

function holdSeatForReconnect(socket) {
  const roomId = playerRoom.get(socket.id);
  if (!roomId) return;

  const room = rooms.get(roomId);
  if (!room || !room.players.has(socket.id)) {
    playerRoom.delete(socket.id);
    return;
  }

  const player = room.players.get(socket.id);
  const oldId = socket.id;
  const playerName = player?.name || '';

  playerRoom.delete(oldId);
  disconnectedPlayers.set(oldId, { roomId, playerName, at: Date.now() });
  clearReconnectGrace(oldId);

  const timer = setTimeout(() => {
    reconnectTimers.delete(oldId);
    disconnectedPlayers.delete(oldId);
    const currentRoom = rooms.get(roomId);
    if (!currentRoom || !currentRoom.players.has(oldId) || isSocketConnected(oldId)) {
      return;
    }
    removePlayerFromRoom(currentRoom, oldId);
  }, RECONNECT_GRACE_MS);

  reconnectTimers.set(oldId, timer);
  console.log(`Seat held for reconnect: ${oldId} in ${roomId}`);
}

function findReconnectSeat(room, roomId, playerName) {
  for (const [playerId, meta] of disconnectedPlayers) {
    if (meta.roomId !== roomId || !room.players.has(playerId)) continue;
    if (playerName && meta.playerName !== playerName) continue;
    return playerId;
  }
  return findDisconnectedSeat(room, playerName);
}

function rejoinRoom(socket, roomId, playerName) {
  const room = rooms.get(roomId);
  if (!room) {
    return { error: 'Room not found.', event: 'room:left', data: { roomId, occupancy: '0/0' } };
  }

  const oldId = findReconnectSeat(room, roomId, playerName);
  if (!oldId) {
    return { error: 'Could not restore your seat in this room.' };
  }

  clearReconnectGrace(oldId);
  migratePlayerSocket(room, oldId, socket.id);
  playerRoom.set(socket.id, roomId);
  socket.join(roomId);

  const snapshot = publicRoom(room, socket.id);
  return { room, snapshot };
}

function createRoomId() {
  return crypto.randomBytes(4).toString('hex');
}

function publicRoom(room, viewerId = null) {
  const playerCount = room.players.size;
  const privateState =
    viewerId && typeof room.engine.getPrivateState === 'function'
      ? room.engine.getPrivateState(room, viewerId)
      : {};

  return {
    id: room.id,
    name: room.name,
    gameType: room.gameType,
    stake: room.stake || 'standard',
    maxPlayers: room.maxPlayers,
    playerCount,
    availableSpots: room.maxPlayers - playerCount,
    occupancy: `${playerCount}/${room.maxPlayers}`,
    hostId: room.hostId,
    rules: room.engine.rules,
    players: Array.from(room.players.values()).map((player) =>
      room.engine.publicPlayer(player, room),
    ),
    createdAt: room.createdAt,
    ...room.engine.extraPublicState(room),
    ...privateState,
  };
}

function emitRoomState(room) {
  for (const playerId of room.players.keys()) {
    if (isBot(playerId)) continue;
    const socket = io.sockets.sockets.get(playerId);
    if (socket) {
      socket.emit('room:state', publicRoom(room, playerId));
    }
  }
}

function listRooms() {
  return Array.from(rooms.values()).map(publicRoom);
}

function broadcastRooms() {
  io.emit('rooms:update', listRooms());
}

function playerNameFrom(payload, socket) {
  if (typeof payload.playerName === 'string' && payload.playerName.trim()) {
    return payload.playerName.trim();
  }
  return `Player-${socket.id.slice(0, 4)}`;
}

function findOpenRoom(gameType, stake = 'standard') {
  return Array.from(rooms.values())
    .filter(
      (room) =>
        room.gameType === gameType &&
        room.players.size < room.maxPlayers &&
        (room.stake || 'standard') === (stake || 'standard'),
    )
    .sort((a, b) => b.players.size - a.players.size)[0];
}

function createMatchRoom(socket, gameType, playerName, stake = 'standard') {
  const engine = createGameEngine(gameType);
  const roomId = createRoomId();
  const room = {
    id: roomId,
    name: `${gameType} ${roomId.slice(0, 4).toUpperCase()}`,
    gameType,
    stake: stake || 'standard',
    maxPlayers: DEFAULT_MAX_PLAYERS[gameType] || 4,
    hostId: socket.id,
    engine,
    seatOrder: [socket.id],
    players: new Map(),
    createdAt: Date.now(),
  };

  room.players.set(socket.id, engine.createPlayer(socket.id, playerName));
  engine.initRoom(room);
  engine.onPlayerJoin(room, socket.id);
  rooms.set(room.id, room);
  playerRoom.set(socket.id, room.id);
  socket.join(room.id);
  return room;
}

function joinMatchRoom(socket, room, playerName) {
  room.players.set(socket.id, room.engine.createPlayer(socket.id, playerName));
  room.seatOrder.push(socket.id);
  room.engine.onPlayerJoin(room, socket.id);
  playerRoom.set(socket.id, room.id);
  socket.join(room.id);
  return room;
}

function bindSocketToRoom(socket, roomId) {
  if (!roomId || !socket) return false;
  const room = rooms.get(roomId);
  if (!room?.players.has(socket.id)) return false;
  playerRoom.set(socket.id, roomId);
  try {
    socket.join(roomId);
  } catch {
    /* ignore */
  }
  return true;
}

/** Resolve the caller's room, softly rebinding if the socket map was dropped mid-session. */
function getCurrentRoom(socket, hint = {}) {
  let roomId = playerRoom.get(socket.id);

  if (!roomId) {
    const hinted = typeof hint.roomId === 'string' ? hint.roomId.trim() : '';
    if (hinted && bindSocketToRoom(socket, hinted)) {
      roomId = hinted;
    }
  }

  // Last resort: socket still sits in a room.players map but playerRoom was cleared.
  if (!roomId) {
    for (const [id, room] of rooms) {
      if (room.players.has(socket.id)) {
        bindSocketToRoom(socket, id);
        roomId = id;
        break;
      }
    }
  }

  if (!roomId) return { error: 'You are not in a room.' };
  const room = rooms.get(roomId);
  if (!room) return { error: 'Room not found.' };
  return { room };
}

function applyEngineResult(room, result, ack) {
  if (result?.broadcast) {
    io.to(room.id).emit(result.broadcast.event, {
      ...result.broadcast.data,
      room: publicRoom(room),
    });
  }

  if (result?.extraBroadcasts) {
    for (const extra of result.extraBroadcasts) {
      io.to(room.id).emit(extra.event, {
        ...extra.data,
        room: publicRoom(room),
      });
    }
  }

  emitRoomState(room);

  scheduleBotActions(room, applyEngineResult);

  if (typeof ack === 'function') {
    ack({
      event: result?.broadcast?.event || 'game:ok',
      ...(result?.broadcast?.data || {}),
    });
  }
}

function dispatchGameAction(socket, action, payload = {}, ack) {
  const reply = (event, data) => {
    socket.emit(event, data);
    if (typeof ack === 'function') ack({ event, ...data });
  };

  const current = getCurrentRoom(socket, payload);
  if (current.error) {
    reply('room:error', {
      message: current.error,
      recoverable: /not in a room/i.test(current.error),
    });
    return;
  }

  const { room } = current;
  let result;
  try {
    result = room.engine.handle(action, { room, socket, payload });
  } catch (err) {
    console.error(`Game action "${action}" failed:`, err);
    reply('room:error', { message: 'An unexpected game error occurred.' });
    return;
  }

  if (result.error) {
    reply('room:error', { message: result.error });
    return;
  }

  try {
    applyEngineResult(room, result, ack);
  } catch (err) {
    console.error(`Failed to apply "${action}" result:`, err);
    reply('room:error', { message: 'Failed to update the game state.' });
  }
}

function leaveRoom(socket) {
  const roomId = playerRoom.get(socket.id);
  if (!roomId) {
    return null;
  }

  const playerId = socket.id;
  const room = rooms.get(roomId);

  playerRoom.delete(playerId);
  socket.leave(roomId);
  clearReconnectGrace(playerId);

  return removePlayerFromRoom(room, playerId, { notifySocket: socket });
}

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);
  socket.emit('rooms:update', listRooms());
  socket.emit('games:list', { gameTypes: GAME_TYPES });

  socket.on('match:quickJoin', (payload = {}, ack) => {
    const reply = (event, data) => {
      socket.emit(event, data);
      if (typeof ack === 'function') ack({ event, ...data });
    };

    if (playerRoom.has(socket.id)) {
      reply('room:error', { message: 'Leave your current room before joining another game.' });
      return;
    }

    const gameType = typeof payload.gameType === 'string' ? payload.gameType.trim() : '';
    if (!GAME_TYPES.includes(gameType)) {
      reply('room:error', {
        message: `Invalid game type. Choose one of: ${GAME_TYPES.join(', ')}.`,
      });
      return;
    }

    const playerName = playerNameFrom(payload, socket);
    const stake =
      typeof payload.stake === 'string' && payload.stake.trim()
        ? payload.stake.trim().toLowerCase()
        : 'standard';
    const existing = findOpenRoom(gameType, stake);
    const created = !existing;
    const room = existing
      ? joinMatchRoom(socket, existing, playerName)
      : createMatchRoom(socket, gameType, playerName, stake);

    onHumanJoinedRoom(room, applyEngineResult);

    const snapshot = publicRoom(room);
    const event = created ? 'room:created' : 'room:joined';
    reply(event, { room: snapshot, occupancy: snapshot.occupancy, matched: true, created });
    socket.emit('match:joined', { room: snapshot, created, occupancy: snapshot.occupancy });

    if (!created) {
      io.to(room.id).emit('room:playerJoined', {
        player: room.engine.publicPlayer(room.players.get(socket.id), room),
        occupancy: snapshot.occupancy,
        room: snapshot,
      });
    }

    emitRoomState(room);
    broadcastRooms();
    console.log(
      created
        ? `Matchmaking created ${room.name} (${snapshot.occupancy}) [${gameType}]`
        : `${playerName} quick-joined ${room.name} (${snapshot.occupancy})`,
    );
  });

  socket.on('room:create', (payload = {}, ack) => {
    const reply = (event, data) => {
      socket.emit(event, data);
      if (typeof ack === 'function') ack({ event, ...data });
    };

    if (playerRoom.has(socket.id)) {
      reply('room:error', { message: 'Leave your current room before creating another.' });
      return;
    }

    const name = typeof payload.roomName === 'string' ? payload.roomName.trim() : '';
    const gameType = typeof payload.gameType === 'string' ? payload.gameType.trim() : '';
    const maxPlayers = Number(payload.maxPlayers);
    const playerName =
      typeof payload.playerName === 'string' && payload.playerName.trim()
        ? payload.playerName.trim()
        : `Player-${socket.id.slice(0, 4)}`;

    if (!name) {
      reply('room:error', { message: 'Room name is required.' });
      return;
    }

    if (!GAME_TYPES.includes(gameType)) {
      reply('room:error', {
        message: `Invalid game type. Choose one of: ${GAME_TYPES.join(', ')}.`,
      });
      return;
    }

    if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS_CAP) {
      reply('room:error', {
        message: `Max players must be an integer between ${MIN_PLAYERS} and ${MAX_PLAYERS_CAP}.`,
      });
      return;
    }

    const engine = createGameEngine(gameType);
    const room = {
      id: createRoomId(),
      name,
      gameType,
      stake:
        typeof payload.stake === 'string' && payload.stake.trim()
          ? payload.stake.trim().toLowerCase()
          : 'standard',
      maxPlayers,
      hostId: socket.id,
      engine,
      seatOrder: [socket.id],
      players: new Map(),
      createdAt: Date.now(),
    };

    room.players.set(socket.id, engine.createPlayer(socket.id, playerName));
    engine.initRoom(room);
    engine.onPlayerJoin(room, socket.id);

    rooms.set(room.id, room);
    playerRoom.set(socket.id, room.id);
    socket.join(room.id);

    onHumanJoinedRoom(room, applyEngineResult);

    const snapshot = publicRoom(room);
    reply('room:created', { room: snapshot, occupancy: snapshot.occupancy });
    emitRoomState(room);
    broadcastRooms();
    console.log(`Room created: ${room.name} (${snapshot.occupancy}) [${gameType}]`);
  });

  socket.on('room:join', (payload = {}, ack) => {
    const reply = (event, data) => {
      socket.emit(event, data);
      if (typeof ack === 'function') ack({ event, ...data });
    };

    const roomId = typeof payload.roomId === 'string' ? payload.roomId.trim() : '';
    const playerName =
      typeof payload.playerName === 'string' && payload.playerName.trim()
        ? payload.playerName.trim()
        : `Player-${socket.id.slice(0, 4)}`;

    if (playerRoom.has(socket.id)) {
      reply('room:error', { message: 'You are already in a room. Leave it first.' });
      return;
    }

    const room = rooms.get(roomId);
    if (!room) {
      reply('room:error', { message: 'Room not found.' });
      return;
    }

    if (room.players.size >= room.maxPlayers) {
      reply('room:error', {
        message: `Room is full (${room.players.size}/${room.maxPlayers}).`,
      });
      return;
    }

    room.players.set(socket.id, room.engine.createPlayer(socket.id, playerName));
    room.seatOrder.push(socket.id);
    room.engine.onPlayerJoin(room, socket.id);
    playerRoom.set(socket.id, room.id);
    socket.join(room.id);

    onHumanJoinedRoom(room, applyEngineResult);

    const snapshot = publicRoom(room);
    reply('room:joined', { room: snapshot, occupancy: snapshot.occupancy });
    io.to(room.id).emit('room:playerJoined', {
      player: room.engine.publicPlayer(room.players.get(socket.id), room),
      occupancy: snapshot.occupancy,
      room: snapshot,
    });
    emitRoomState(room);
    broadcastRooms();
    console.log(`${playerName} joined ${room.name} (${snapshot.occupancy})`);
  });

  socket.on('room:rejoin', (payload = {}, ack) => {
    const reply = (event, data) => {
      socket.emit(event, data);
      if (typeof ack === 'function') ack({ event, ...data });
    };

    const roomId = typeof payload.roomId === 'string' ? payload.roomId.trim() : '';
    const playerName = playerNameFrom(payload, socket);

    if (playerRoom.has(socket.id)) {
      const currentRoomId = playerRoom.get(socket.id);
      const currentRoom = rooms.get(currentRoomId);
      if (currentRoom) {
        const snapshot = publicRoom(currentRoom, socket.id);
        reply('room:state', snapshot);
        return;
      }
      playerRoom.delete(socket.id);
    }

    if (!roomId) {
      reply('room:error', { message: 'Room id is required to rejoin.' });
      return;
    }

    const result = rejoinRoom(socket, roomId, playerName);
    if (result.error) {
      if (result.event) {
        reply(result.event, result.data);
      } else {
        reply('room:error', { message: result.error });
      }
      return;
    }

    const { snapshot } = result;
    reply('room:joined', {
      room: snapshot,
      occupancy: snapshot.occupancy,
      rejoined: true,
    });
    emitRoomState(result.room);
    broadcastRooms();
    console.log(`${playerName} rejoined ${result.room.name} (${snapshot.occupancy})`);
  });

  socket.on('room:leave', (_payload, ack) => {
    if (!playerRoom.has(socket.id)) {
      const data = { roomId: null, occupancy: '0/0' };
      socket.emit('room:left', data);
      if (typeof ack === 'function') ack({ event: 'room:left', ...data });
      return;
    }

    const result = leaveRoom(socket);
    if (typeof ack === 'function') {
      ack({ event: 'room:left', ...result });
    }
  });

  socket.on('rooms:list', (ack) => {
    const roomsList = listRooms();
    socket.emit('rooms:update', roomsList);
    if (typeof ack === 'function') ack(roomsList);
  });

  socket.on('game:event', (payload = {}, ack) => {
    const action = payload.action || payload.type;
    dispatchGameAction(socket, action, payload, ack);
  });

  socket.on('game:bet', (payload = {}, ack) => {
    dispatchGameAction(socket, 'bet', payload, ack);
  });

  socket.on('game:endRound', (payload = {}, ack) => {
    dispatchGameAction(socket, 'endRound', payload, ack);
  });

  socket.on('game:deal', (payload = {}, ack) => {
    dispatchGameAction(socket, 'deal', payload, ack);
  });

  socket.on('game:startRound', (payload = {}, ack) => {
    dispatchGameAction(socket, 'startRound', payload, ack);
  });

  socket.on('game:hit', (payload = {}, ack) => {
    dispatchGameAction(socket, 'hit', payload, ack);
  });

  socket.on('game:stay', (payload = {}, ack) => {
    dispatchGameAction(socket, 'stay', payload, ack);
  });

  socket.on('game:forfeit', (payload = {}, ack) => {
    dispatchGameAction(socket, 'forfeit', payload, ack);
  });

  socket.on('game:roll', (payload = {}, ack) => {
    dispatchGameAction(socket, 'roll', payload, ack);
  });

  socket.on('game:move', (payload = {}, ack) => {
    dispatchGameAction(socket, 'move', payload, ack);
  });

  socket.on('game:fold', (payload = {}, ack) => {
    dispatchGameAction(socket, 'fold', payload, ack);
  });

  socket.on('game:check', (payload = {}, ack) => {
    dispatchGameAction(socket, 'check', payload, ack);
  });

  socket.on('game:call', (payload = {}, ack) => {
    dispatchGameAction(socket, 'call', payload, ack);
  });

  socket.on('game:raise', (payload = {}, ack) => {
    dispatchGameAction(socket, 'raise', payload, ack);
  });

  socket.on('disconnect', () => {
    holdSeatForReconnect(socket);
    console.log(`Player disconnected: ${socket.id}`);
  });
});

server.on('error', (err) => {
  console.error('HTTP server error:', err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Server running on ${HOST}:${PORT}`);
});
