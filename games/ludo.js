const { GameEngine, occupiedSeats } = require('./GameEngine');
const {
  COLORS,
  SAFE_CELLS,
  FINISHED,
  YARD,
  MAIN_LENGTH,
  colorForSeat,
  isSafeCell,
  tokenPublic,
  createTokens,
  legalMoves,
  tokenMainCell,
  absoluteCell,
} = require('./ludoPaths');
const { seatIndexForPlayer, assignSeat, freeSeat, publicSeatSlots } = require('./tableSeats');

/**
 * Classic 4-player Ludo with yards, home stretch, capture, and safe zones.
 */
class LudoEngine extends GameEngine {
  constructor() {
    super('Ludo', {
      usesDealerRotation: false,
      usesCommission: false,
      usesPot: false,
      ludoBoard: true,
      maxTokens: 4,
      tableSeats: 4,
    });
  }

  initRoom(room) {
    super.initRoom(room);
    room.maxPlayers = Math.min(room.maxPlayers || 4, 4);
    room.seatSlots = Array(4).fill(null);
    room.dealerId = null;
    room.dealerRotationCount = 0;
    room.totalCommissionCents = 0;
    room.game = {
      turnPlayerId: room.hostId,
      lastRoll: null,
      pendingRoll: null,
      winnerId: null,
      rankings: [],
      colors: {},
      tokensByPlayer: new Map(),
      extraTurn: false,
    };
  }

  assignColor(room, playerId) {
    const seat = seatIndexForPlayer(room, playerId);
    const color = colorForSeat(seat == null ? occupiedSeats(room).length - 1 : seat);
    room.game.colors[playerId] = color;
    room.game.tokensByPlayer.set(playerId, createTokens(color));
  }

  onPlayerJoin(room, playerId) {
    if (!room.seatSlots || room.seatSlots.length !== 4) {
      room.seatSlots = Array(4).fill(null);
    }
    assignSeat(room, playerId);
    this.assignColor(room, playerId);
    if (!room.game.turnPlayerId) room.game.turnPlayerId = playerId;
  }

  onPlayerLeave(room, playerId) {
    freeSeat(room, playerId);
    room.game.tokensByPlayer.delete(playerId);
    delete room.game.colors[playerId];
    if (room.game.turnPlayerId === playerId) {
      this.nextTurn(room);
    }
  }

  nextTurn(room) {
    const seats = occupiedSeats(room);
    if (!seats.length) {
      room.game.turnPlayerId = null;
      return;
    }
    const idx = seats.indexOf(room.game.turnPlayerId);
    const start = idx >= 0 ? idx : 0;
    room.game.turnPlayerId = seats[(start + 1) % seats.length];
    room.game.pendingRoll = null;
    room.game.lastRoll = null;
    room.game.extraTurn = false;
  }

  publicPlayer(player, room) {
    const color = room.game.colors[player.id] || null;
    return {
      ...super.publicPlayer(player, room),
      seatIndex: seatIndexForPlayer(room, player.id),
      isDealer: false,
      isTurn: room.game.turnPlayerId === player.id,
      color,
      finishedTokens: (room.game.tokensByPlayer.get(player.id) || []).filter(
        (t) => t.pathIndex === FINISHED || t.pathIndex >= 57,
      ).length,
    };
  }

  serializeTokens(room) {
    const out = {};
    for (const [playerId, tokens] of room.game.tokensByPlayer) {
      const color = room.game.colors[playerId];
      out[playerId] = tokens.map((t) => ({
        id: t.id,
        color,
        index: t.index,
        ...tokenPublic(t, color),
      }));
    }
    return out;
  }

  extraPublicState(room) {
    const turnId = room.game.turnPlayerId;
    const pending = room.game.pendingRoll;
    let moves = [];
    if (pending != null && turnId) {
      const tokens = room.game.tokensByPlayer.get(turnId) || [];
      const color = room.game.colors[turnId];
      moves = legalMoves(tokens, color, pending);
    }

    return {
      dealerId: null,
      dealerRotationCount: 0,
      dealerRotationLimit: null,
      totalCommission: 0,
      pot: 0,
      roundsPlayed: room.roundsPlayed,
      tableSeats: 4,
      seatSlots: (publicSeatSlots(room) || []).slice(0, 4),
      ludo: {
        turnPlayerId: turnId,
        lastRoll: room.game.lastRoll,
        pendingRoll: pending,
        winnerId: room.game.winnerId,
        rankings: room.game.rankings,
        colors: { ...room.game.colors },
        tokens: this.serializeTokens(room),
        legalMoves: moves,
        safeCells: [...SAFE_CELLS],
        extraTurn: room.game.extraTurn,
        boardSize: MAIN_LENGTH,
      },
    };
  }

  findToken(room, playerId, tokenId) {
    const tokens = room.game.tokensByPlayer.get(playerId) || [];
    return tokens.find((t) => t.id === tokenId) || null;
  }

  captureOn(room, moverId, cell) {
    if (cell == null || isSafeCell(cell)) return null;
    for (const [playerId, tokens] of room.game.tokensByPlayer) {
      if (playerId === moverId) continue;
      const color = room.game.colors[playerId];
      for (const token of tokens) {
        if (tokenMainCell(token, color) === cell) {
          token.pathIndex = YARD;
          return { playerId, tokenId: token.id, color };
        }
      }
    }
    return null;
  }

  checkFinished(room, playerId) {
    const tokens = room.game.tokensByPlayer.get(playerId) || [];
    return tokens.every((t) => t.pathIndex === FINISHED || t.pathIndex >= 57);
  }

  roll(room, socket) {
    if (room.game.winnerId && room.game.rankings.length >= occupiedSeats(room).length - 1) {
      return { error: 'This Ludo match is finished.' };
    }
    if (socket.id !== room.game.turnPlayerId) {
      return { error: 'Wait for your turn to roll.' };
    }
    if (room.game.pendingRoll != null) {
      return { error: 'Choose a token to move with your current roll.' };
    }

    const roll = 1 + Math.floor(Math.random() * 6);
    room.game.lastRoll = roll;
    room.game.pendingRoll = roll;
    room.roundsPlayed += 1;

    const tokens = room.game.tokensByPlayer.get(socket.id) || [];
    const color = room.game.colors[socket.id];
    const moves = legalMoves(tokens, color, roll);

    // No legal move — pass turn (unless 6 grants another roll attempt without move)
    if (moves.length === 0) {
      room.game.pendingRoll = null;
      if (roll === 6) {
        room.game.extraTurn = true;
        // Keep turn for another roll
      } else {
        this.nextTurn(room);
      }
      return {
        broadcast: {
          event: 'game:ludoRolled',
          data: {
            gameType: this.gameType,
            playerId: socket.id,
            roll,
            legalMoves: [],
            passed: true,
            turnPlayerId: room.game.turnPlayerId,
          },
        },
      };
    }

    // Auto-move if only one legal option
    if (moves.length === 1) {
      return this.applyMove(room, socket.id, moves[0], roll);
    }

    return {
      broadcast: {
        event: 'game:ludoRolled',
        data: {
          gameType: this.gameType,
          playerId: socket.id,
          roll,
          legalMoves: moves,
          turnPlayerId: room.game.turnPlayerId,
        },
      },
    };
  }

  move(room, socket, payload = {}) {
    if (socket.id !== room.game.turnPlayerId) {
      return { error: 'Wait for your turn to move.' };
    }
    const roll = room.game.pendingRoll;
    if (roll == null) {
      return { error: 'Roll the dice before moving a token.' };
    }
    const tokenId = payload.tokenId;
    const tokens = room.game.tokensByPlayer.get(socket.id) || [];
    const color = room.game.colors[socket.id];
    const moves = legalMoves(tokens, color, roll);
    const chosen = moves.find((m) => m.tokenId === tokenId);
    if (!chosen) {
      return { error: 'That token cannot move with this roll.' };
    }
    return this.applyMove(room, socket.id, chosen, roll);
  }

  applyMove(room, playerId, move, roll) {
    const token = this.findToken(room, playerId, move.tokenId);
    if (!token) return { error: 'Token not found.' };
    const color = room.game.colors[playerId];

    token.pathIndex = move.to === FINISHED ? FINISHED : move.to;
    room.game.pendingRoll = null;

    let captured = null;
    if (token.pathIndex >= 0 && token.pathIndex < MAIN_LENGTH) {
      const cell = absoluteCell(color, token.pathIndex);
      captured = this.captureOn(room, playerId, cell);
    }

    let finishedPlayer = false;
    if (this.checkFinished(room, playerId)) {
      finishedPlayer = true;
      if (!room.game.rankings.includes(playerId)) {
        room.game.rankings.push(playerId);
      }
      if (!room.game.winnerId) room.game.winnerId = playerId;
    }

    const gotExtra = roll === 6 || Boolean(captured) || Boolean(move.finished);
    if (finishedPlayer || room.game.winnerId === playerId) {
      // Winner's turn ends; others may continue for rankings
      this.nextTurn(room);
    } else if (gotExtra) {
      room.game.extraTurn = true;
      // Keep turn — another roll
    } else {
      this.nextTurn(room);
    }

    return {
      broadcast: {
        event: 'game:ludoMoved',
        data: {
          gameType: this.gameType,
          playerId,
          tokenId: move.tokenId,
          tokenIndex: token.index,
          color,
          roll,
          from: move.from,
          to: token.pathIndex,
          captured,
          finished: Boolean(move.finished),
          winnerId: room.game.winnerId,
          rankings: room.game.rankings,
          turnPlayerId: room.game.turnPlayerId,
          extraTurn: gotExtra && !finishedPlayer,
        },
      },
    };
  }

  handle(action, { room, socket, payload }) {
    if (action === 'roll') return this.roll(room, socket);
    if (action === 'move') return this.move(room, socket, payload);
    return super.handle(action);
  }
}

module.exports = { LudoEngine };
