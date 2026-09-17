import { useEffect, useRef, useState } from 'react';
import { socket, SOCKET_URL } from './socket';
import { GameTable } from './components/GameTable';
import { PokerTable } from './components/PokerTable';
import { LudoBoard } from './components/LudoBoard';
import { GameHistory } from './components/GameHistory';
import { AuthPanel } from './components/AuthPanel';
import { useAuth } from './auth/AuthContext';
import { upsertRoomSession, clearRoomSession } from './lib/profile';
import {
  subscribeRoomSession,
  joinRoomPresence,
  heartbeatRoomSession,
  resolveRejoinTarget,
} from './lib/roomRealtime';
import { fx, isMuted, toggleMuted, unlockAudio } from './fx';
import { SiteFooter } from './pages/SiteChrome.jsx';
import './App.css';

const GAME_TYPES = ['Shan Koe Mee', 'Koe Mee', 'Poker', 'Ludo'];
const ROOM_SESSION_KEY = 'roomSession';
const STAKE_OPTIONS = [
  { id: 'casual', label: 'Casual', hint: 'Friendly tables' },
  { id: 'standard', label: 'Standard', hint: 'Regular stakes' },
  { id: 'high', label: 'High', hint: 'Bigger action' },
];

const GAME_META = {
  'Shan Koe Mee': {
    emoji: '🀄',
    hint: 'vs Bank · Natural 8/9 · Suit ♠>♥>♦>♣ · Squeeze to peek',
    tag: 'Cards',
  },
  'Koe Mee': {
    emoji: '🎴',
    hint: '3-card showdown — 9 is highest',
    tag: 'Cards',
  },
  Poker: {
    emoji: '♠',
    hint: 'Texas Hold\'em · Fold / Check / Call / Raise · 5 seats',
    tag: 'Cards',
  },
  Ludo: {
    emoji: '🎲',
    hint: 'Classic board · Capture · Safe zones · Race home',
    tag: 'Board',
  },
};

function readRoomSession() {
  try {
    const raw = localStorage.getItem(ROOM_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeRoomSession(session) {
  if (session?.roomId) {
    localStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(ROOM_SESSION_KEY);
  }
}

function historyKey(roomId) {
  return `skmHistory:${roomId || 'session'}`;
}

function readHistory(roomId) {
  try {
    const raw = sessionStorage.getItem(historyKey(roomId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeHistory(roomId, entries) {
  try {
    sessionStorage.setItem(historyKey(roomId), JSON.stringify(entries.slice(0, 40)));
  } catch {
    /* ignore */
  }
}

function sameHistoryRound(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  return (
    a.round === b.round &&
    a.myPoints === b.myPoints &&
    a.bankPoints === b.bankPoints &&
    Math.abs((a.at || 0) - (b.at || 0)) < 8000
  );
}

function App() {
  const {
    user,
    profile,
    displayName: authDisplayName,
    isSignedIn,
    pushHistory,
    pushBalance,
  } = useAuth();
  const authUserId = user?.id || null;
  const authUserIdRef = useRef(authUserId);
  authUserIdRef.current = authUserId;

  const [connected, setConnected] = useState(socket.connected);
  const [currentRoom, setCurrentRoom] = useState(null);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('playerName') || '');
  const [error, setError] = useState('');
  const [matchingGame, setMatchingGame] = useState('');
  const [rejoining, setRejoining] = useState(() => Boolean(readRoomSession()?.roomId));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(() => readHistory(readRoomSession()?.roomId));
  const [muted, setMutedState] = useState(() => isMuted());
  const [stake, setStake] = useState(() => localStorage.getItem('lobbyStake') || 'standard');
  const [lobbyFilter, setLobbyFilter] = useState('all');
  const [openRooms, setOpenRooms] = useState([]);
  const [createGameType, setCreateGameType] = useState('Shan Koe Mee');
  const [createRoomName, setCreateRoomName] = useState('');
  const pendingActionRef = useRef(null);
  const lastEmitRef = useRef(null);
  const lastShowdownSig = useRef('');
  const historySyncedRef = useRef(false);
  const pushHistoryRef = useRef(pushHistory);
  pushHistoryRef.current = pushHistory;
  const pushBalanceRef = useRef(pushBalance);
  pushBalanceRef.current = pushBalance;
  const lastSyncedBalanceRef = useRef(null);

  // Prefer Google profile name once signed in (keeps seats consistent across games).
  useEffect(() => {
    if (!isSignedIn || !authDisplayName) return;
    setPlayerName((prev) => {
      if (prev && prev === authDisplayName) return prev;
      if (!prev || prev === localStorage.getItem('playerName')) return authDisplayName;
      return authDisplayName;
    });
  }, [isSignedIn, authDisplayName]);

  // Hydrate local history from Supabase profile once per sign-in.
  useEffect(() => {
    if (!isSignedIn || !profile) return;
    if (historySyncedRef.current) return;
    historySyncedRef.current = true;
    const remote = Array.isArray(profile.history) ? profile.history : [];
    if (remote.length) {
      setHistory((prev) => {
        if (prev.length >= remote.length) return prev;
        const roomId = readRoomSession()?.roomId;
        writeHistory(roomId, remote);
        return remote;
      });
    }
  }, [isSignedIn, profile]);

  useEffect(() => {
    if (!isSignedIn) historySyncedRef.current = false;
  }, [isSignedIn]);

  // Realtime: watch own room_sessions row so another tab / device can restore the seat.
  useEffect(() => {
    if (!authUserId) return undefined;
    return subscribeRoomSession(authUserId, (row) => {
      if (!row?.room_id) return;
      const local = readRoomSession();
      if (local?.roomId === row.room_id) return;
      if (local?.roomId && local.roomId !== row.room_id) return; // local active room wins
      writeRoomSession({
        roomId: row.room_id,
        playerName: row.player_name || playerName.trim(),
        gameType: row.game_type || '',
        userId: authUserId,
      });
      if (!socket.connected) return;
      setRejoining(true);
      socket.emit('room:rejoin', {
        roomId: row.room_id,
        playerName: row.player_name || playerName.trim(),
      });
    });
  }, [authUserId, playerName]);

  // Presence channel + heartbeat while seated at a table.
  useEffect(() => {
    if (!currentRoom?.id || !authUserId) return undefined;
    const presence = joinRoomPresence({
      roomId: currentRoom.id,
      userId: authUserId,
      playerName: playerName.trim(),
      gameType: currentRoom.gameType || '',
    });
    const beat = () => {
      heartbeatRoomSession({
        userId: authUserId,
        roomId: currentRoom.id,
        gameType: currentRoom.gameType || '',
        playerName: playerName.trim(),
      }).catch(() => {});
    };
    beat();
    const timer = setInterval(beat, 25_000);
    return () => {
      clearInterval(timer);
      presence.leave();
    };
  }, [currentRoom?.id, currentRoom?.gameType, authUserId, playerName]);

  useEffect(() => {
    const persistRoomSession = (room) => {
      const name = playerName.trim() || localStorage.getItem('playerName') || '';
      const session = {
        roomId: room.id,
        playerName: name,
        gameType: room.gameType || '',
        userId: authUserIdRef.current || undefined,
      };
      writeRoomSession(session);
      if (authUserIdRef.current) {
        upsertRoomSession({
          userId: authUserIdRef.current,
          roomId: room.id,
          gameType: room.gameType || '',
          playerName: name,
        }).catch(() => {});
      }
    };

    const tryRejoin = () => {
      const local = readRoomSession();
      setRejoining(Boolean(local?.roomId) || Boolean(authUserIdRef.current));
      resolveRejoinTarget(local, authUserIdRef.current)
        .then((target) => {
          if (!target?.roomId) {
            setRejoining(false);
            return;
          }
          if (!local?.roomId) {
            writeRoomSession({
              roomId: target.roomId,
              playerName: target.playerName || playerName.trim(),
              gameType: target.gameType || '',
              userId: authUserIdRef.current || undefined,
            });
          }
          setRejoining(true);
          socket.emit('room:rejoin', {
            roomId: target.roomId,
            playerName: target.playerName || playerName.trim(),
          });
        })
        .catch(() => {
          if (!local?.roomId) {
            setRejoining(false);
            return;
          }
          setRejoining(true);
          socket.emit('room:rejoin', {
            roomId: local.roomId,
            playerName: local.playerName || playerName.trim(),
          });
        });
    };

    const flushPendingAction = () => {
      const pending = pendingActionRef.current;
      if (!pending) return;
      pendingActionRef.current = null;
      socket.emit(pending.event, pending.payload || {});
    };

    const onConnect = () => {
      setConnected(true);
      tryRejoin();
      socket.emit('rooms:list');
    };
    const onDisconnect = () => setConnected(false);
    const onCreated = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
      setRejoining(false);
      setError('');
      persistRoomSession(room);
      setHistory(readHistory(room.id));
      flushPendingAction();
    };
    const onJoined = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
      setRejoining(false);
      setError('');
      persistRoomSession(room);
      setHistory(readHistory(room.id));
      flushPendingAction();
    };
    const onLeft = () => {
      setCurrentRoom(null);
      setRejoining(false);
      writeRoomSession(null);
      pendingActionRef.current = null;
      if (authUserIdRef.current) {
        clearRoomSession(authUserIdRef.current).catch(() => {});
      }
    };
    const onState = (room) => {
      setCurrentRoom(room);
      setRejoining(false);
      setError('');
      persistRoomSession(room);
      flushPendingAction();
    };
    const onError = ({ message, recoverable } = {}) => {
      setMatchingGame('');
      const msg = message || 'Something went wrong.';

      // Soft-recover membership instead of kicking the player to lobby mid-hand.
      if (recoverable || /not in a room/i.test(msg)) {
        if (lastEmitRef.current && !pendingActionRef.current) {
          pendingActionRef.current = lastEmitRef.current;
        }
        setRejoining(true);
        setError('Reconnecting to your table…');
        resolveRejoinTarget(readRoomSession(), authUserIdRef.current)
          .then((target) => {
            if (!target?.roomId) {
              setRejoining(false);
              setError(msg);
              return;
            }
            writeRoomSession({
              roomId: target.roomId,
              playerName: target.playerName || playerName.trim(),
              gameType: target.gameType || '',
              userId: authUserIdRef.current || undefined,
            });
            socket.emit('room:rejoin', {
              roomId: target.roomId,
              playerName: target.playerName || playerName.trim(),
            });
          })
          .catch(() => {
            const session = readRoomSession();
            if (!session?.roomId) {
              setRejoining(false);
              setError(msg);
              return;
            }
            socket.emit('room:rejoin', {
              roomId: session.roomId,
              playerName: session.playerName || playerName.trim(),
            });
          });
        return;
      }

      setRejoining(false);
      if (msg.includes('Could not restore your seat') || msg.includes('Room not found')) {
        writeRoomSession(null);
        setCurrentRoom(null);
      }
      setError(msg);
    };

    const onRoundResult = (payload = {}) => {
      const room = payload.room;
      const roomId = room?.id || readRoomSession()?.roomId;
      const myId = socket.id;
      const comparisons = payload.comparisons || payload.room?.lastShowdown?.comparisons || [];
      const mine = comparisons.find((c) => c.playerId === myId);
      const bankEval = payload.bankEval || payload.room?.lastShowdown?.bankEval;
      const winnerIds = payload.winnerIds || payload.room?.lastShowdown?.winnerIds || [];
      const forfeit = room?.myDecision === 'forfeit' || mine?.forfeit;
      const won = Boolean(mine?.winner === 'player' || winnerIds.includes(myId));
      const tied = Boolean(mine?.winner === 'tie' || mine?.tie);
      const lost = !won && !tied && !forfeit && Boolean(mine || winnerIds.length);

      if (won) fx.win();
      else if (lost) fx.lose();

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        round: (room?.dealerRotationCount || 0) + 1,
        at: Date.now(),
        myPoints: room?.myHand?.points ?? mine?.playerPoints ?? mine?.points ?? null,
        myLabel: room?.myHand?.label || mine?.playerLabel || null,
        bankPoints: bankEval?.points ?? payload.bankPoints ?? null,
        bankLabel: bankEval?.label || payload.bankLabel || null,
        won,
        lost,
        tied,
        forfeit,
        winnerIds,
        payoutText: mine?.payoutText || mine?.netText || null,
      };

      setHistory((prev) => {
        if (prev.some((p) => sameHistoryRound(p, entry))) return prev;
        const next = [entry, ...prev].slice(0, 40);
        writeHistory(roomId, next);
        pushHistoryRef.current?.(next)?.catch?.(() => {});
        return next;
      });
    };

    const onRoomsUpdate = (rooms) => {
      setOpenRooms(Array.isArray(rooms) ? rooms : []);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:created', onCreated);
    socket.on('room:joined', onJoined);
    socket.on('match:joined', onJoined);
    socket.on('room:left', onLeft);
    socket.on('room:state', onState);
    socket.on('room:error', onError);
    socket.on('game:roundResult', onRoundResult);
    socket.on('rooms:update', onRoomsUpdate);

    if (!socket.connected) {
      socket.connect();
    } else {
      tryRejoin();
      socket.emit('rooms:list');
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:created', onCreated);
      socket.off('room:joined', onJoined);
      socket.off('match:joined', onJoined);
      socket.off('room:left', onLeft);
      socket.off('room:state', onState);
      socket.off('room:error', onError);
      socket.off('game:roundResult', onRoundResult);
      socket.off('rooms:update', onRoomsUpdate);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('playerName', playerName);
  }, [playerName]);

  // Fallback history capture when only lastShowdown updates via room:state
  useEffect(() => {
    const showdown = currentRoom?.lastShowdown;
    if (!showdown || !currentRoom?.id) return;
    const sig = JSON.stringify({
      bank: showdown.bankLabel || showdown.bankPoints,
      hands: (showdown.hands || []).map((h) => [h.playerId, h.points, h.won]),
      at: showdown.at || showdown.settledAt || showdown.bankerName,
    });
    if (sig === lastShowdownSig.current) return;
    lastShowdownSig.current = sig;

    const myId = socket.id;
    const me = (showdown.hands || []).find((h) => h.playerId === myId);
    if (!me && !(showdown.comparisons || []).some((c) => c.playerId === myId)) return;

    const comparison = (showdown.comparisons || []).find((c) => c.playerId === myId);
    const won = Boolean(me?.won || comparison?.winner === 'player');
    const tied = Boolean(comparison?.winner === 'tie');
    const forfeit = Boolean(comparison?.forfeit || currentRoom.myDecision === 'forfeit');
    const entry = {
      id: `sd-${sig.slice(0, 24)}`,
      round: (currentRoom.dealerRotationCount || 0) + 1,
      at: Date.now(),
      myPoints: me?.points ?? comparison?.playerPoints ?? currentRoom.myHand?.points ?? null,
      myLabel: me?.label || comparison?.playerLabel || currentRoom.myHand?.label || null,
      bankPoints: showdown.bankPoints ?? showdown.bankEval?.points ?? null,
      bankLabel: showdown.bankLabel || showdown.bankEval?.label || null,
      won,
      lost: !won && !tied && !forfeit,
      tied,
      forfeit,
      winnerIds: showdown.winnerIds || [],
      payoutText: comparison?.payoutText || me?.payoutText || null,
    };

    setHistory((prev) => {
      if (prev.some((p) => sameHistoryRound(p, entry))) return prev;
      const next = [entry, ...prev].slice(0, 40);
      writeHistory(currentRoom.id, next);
      pushHistoryRef.current?.(next)?.catch?.(() => {});
      return next;
    });
  }, [currentRoom]);

  // Keep chip balance on the profile when the local seat stack changes (Poker / SKM).
  useEffect(() => {
    if (!isSignedIn || !currentRoom) return;
    const me = currentRoom.players?.find((p) => p.id === socket.id);
    const stack = me?.chips ?? me?.stack ?? me?.balance;
    const n = Number(stack);
    if (!Number.isFinite(n)) return;
    if (lastSyncedBalanceRef.current === n) return;
    lastSyncedBalanceRef.current = n;
    pushBalanceRef.current?.(n)?.catch?.(() => {});
  }, [isSignedIn, currentRoom]);

  const emitGame = (event, payload = {}) => {
    setError('');
    unlockAudio();
    const session = readRoomSession();
    const roomId = currentRoom?.id || session?.roomId;
    const fullPayload = roomId ? { ...payload, roomId } : payload;
    lastEmitRef.current = { event, payload: fullPayload };

    if (!socket.connected) {
      pendingActionRef.current = { event, payload: fullPayload };
      setError('Reconnecting… action will retry.');
      return;
    }
    if (!currentRoom && session?.roomId) {
      pendingActionRef.current = { event, payload: fullPayload };
      setRejoining(true);
      socket.emit('room:rejoin', {
        roomId: session.roomId,
        playerName: session.playerName || playerName.trim(),
      });
      return;
    }
    socket.emit(event, fullPayload);
  };

  const quickJoin = (gameType) => {
    if (!socket || currentRoom || matchingGame) return;
    setError('');
    unlockAudio();
    setMatchingGame(gameType);
    try {
      localStorage.setItem('lobbyStake', stake);
    } catch {
      /* ignore */
    }
    socket.emit('match:quickJoin', {
      gameType,
      playerName: playerName.trim(),
      stake,
    });
  };

  const joinRoomById = (roomId) => {
    if (!socket || currentRoom || matchingGame || !roomId) return;
    setError('');
    unlockAudio();
    setMatchingGame('joining');
    socket.emit('room:join', { roomId, playerName: playerName.trim() });
  };

  const createNamedRoom = (e) => {
    e?.preventDefault?.();
    if (!socket || currentRoom || matchingGame) return;
    setError('');
    unlockAudio();
    const name =
      createRoomName.trim() ||
      `${createGameType} ${stake} ${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    setMatchingGame(createGameType);
    const maxPlayers = createGameType === 'Ludo' ? 4 : 5;
    socket.emit('room:create', {
      roomName: name,
      gameType: createGameType,
      maxPlayers,
      playerName: playerName.trim(),
      stake,
    });
  };

  const leaveRoom = () => {
    if (!socket) return;
    setError('');
    writeRoomSession(null);
    pendingActionRef.current = null;
    if (authUserIdRef.current) {
      clearRoomSession(authUserIdRef.current).catch(() => {});
    }
    socket.emit('room:leave');
  };

  const placeBet = (amount) => emitGame('game:bet', { amount });
  const startRound = () => emitGame('game:startRound');
  const showdown = () => emitGame('game:deal');
  const hit = () => emitGame('game:hit');
  const stay = () => emitGame('game:stay');
  const forfeit = () => emitGame('game:forfeit');
  const rollDice = () => emitGame('game:roll');
  const moveToken = (tokenId) => emitGame('game:move', { tokenId });
  const pokerFold = () => emitGame('game:fold');
  const pokerCheck = () => emitGame('game:check');
  const pokerCall = () => emitGame('game:call');
  const pokerRaise = (amount) => emitGame('game:raise', { amount });

  const onToggleMute = () => {
    const next = toggleMuted();
    setMutedState(next);
    if (!next) unlockAudio();
  };

  const rules = currentRoom?.rules || {};
  const isDealer = Boolean(rules.usesDealerRotation && currentRoom?.dealerId === socket.id);
  const roundPhase = currentRoom?.roundPhase || 'waiting';
  const cardsPerPlayer = rules.cardsPerPlayer || 0;
  const isHoldem = currentRoom?.gameType === 'Poker' || Boolean(rules.holdem);
  const isSkmLike =
    Boolean(rules.usesShowdown && cardsPerPlayer > 0) && !isHoldem && currentRoom?.gameType !== 'Poker';
  const visibleGames =
    lobbyFilter === 'all'
      ? GAME_TYPES
      : GAME_TYPES.filter((g) => GAME_META[g].tag.toLowerCase() === lobbyFilter);

  return (
    <div className={`app ${currentRoom ? 'app--in-room' : ''}`}>
      {!currentRoom && (
        <>
          <header className="topbar lobby-hero">
            <div>
              <p className="lobby-kicker">Adult club · 18+</p>
              <h1>Game Platform</h1>
              <p className="subtitle">
                Shan Koe Mee, Texas Hold&apos;em, and classic Ludo — one lobby, stable seats.
              </p>
            </div>
            <div className={`status ${connected ? 'online' : ''}`}>
              <span className="dot" />
              {connected ? `Connected to ${SOCKET_URL.replace(/^https?:\/\//, '')}` : 'Connecting…'}
            </div>
            <label className="player-field">
              Display name
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Your name"
                maxLength={24}
                readOnly={isSignedIn}
                title={isSignedIn ? 'Synced from your Google account' : undefined}
              />
            </label>
          </header>

          <AuthPanel />

          {error && <p className="error">{error}</p>}

          {rejoining && !currentRoom && (
            <p className="muted">Reconnecting to your table…</p>
          )}

          <div className="lobby-toolbar">
            <div className="lobby-filters">
              {['all', 'cards', 'board'].map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`lobby-chip ${lobbyFilter === id ? 'is-active' : ''}`}
                  onClick={() => setLobbyFilter(id)}
                >
                  {id === 'all' ? 'All games' : id === 'cards' ? 'Card tables' : 'Board games'}
                </button>
              ))}
            </div>
            <div className="lobby-stakes" role="group" aria-label="Stake level">
              {STAKE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`lobby-chip ${stake === opt.id ? 'is-active' : ''}`}
                  onClick={() => setStake(opt.id)}
                  title={opt.hint}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <h2 className="section-title">Choose a table</h2>
          <div className="games">
            {visibleGames.map((game) => (
              <article
                key={game}
                className={`game-card game-card--${game.toLowerCase().replace(/\s+/g, '-')}`}
                onClick={() => quickJoin(game)}
              >
                <div className="game-card-top">
                  <div className="emoji">{GAME_META[game].emoji}</div>
                  <span className="game-tag">{GAME_META[game].tag}</span>
                </div>
                <h3>{game === 'Poker' ? "Texas Hold'em" : game}</h3>
                <p>{GAME_META[game].hint}</p>
                <button
                  type="button"
                  className="create"
                  disabled={!connected || Boolean(matchingGame)}
                  onClick={(e) => {
                    e.stopPropagation();
                    quickJoin(game);
                  }}
                >
                  {matchingGame === game ? 'Finding table…' : `Quick Join · ${stake}`}
                </button>
              </article>
            ))}
          </div>

          <section className="lobby-rooms">
            <div className="room-head">
              <h2 className="section-title">Open rooms</h2>
              <button
                type="button"
                className="ghost"
                disabled={!connected}
                onClick={() => socket.emit('rooms:list')}
              >
                Refresh
              </button>
            </div>
            <div className="room-list">
              {openRooms.length === 0 && (
                <p className="empty">No open rooms yet — quick join or create one below.</p>
              )}
              {openRooms
                .filter((r) => (lobbyFilter === 'all' ? true : visibleGames.includes(r.gameType)))
                .filter((r) => !stake || (r.stake || 'standard') === stake)
                .map((room) => {
                  const full = room.playerCount >= room.maxPlayers;
                  return (
                    <div key={room.id} className="room-row">
                      <div>
                        <strong>{room.name}</strong>
                        <span className="muted">
                          {room.gameType === 'Poker' ? "Texas Hold'em" : room.gameType}
                          {' · '}
                          {room.stake || 'standard'}
                        </span>
                      </div>
                      <span className={`occupancy ${full ? 'full' : ''}`}>{room.occupancy}</span>
                      <button
                        type="button"
                        className="create"
                        disabled={!connected || full || Boolean(matchingGame)}
                        onClick={() => joinRoomById(room.id)}
                      >
                        {full ? 'Full' : matchingGame === 'joining' ? 'Joining…' : 'Join'}
                      </button>
                    </div>
                  );
                })}
            </div>

            <h2 className="section-title">Create a room</h2>
            <form className="create-form" onSubmit={createNamedRoom}>
              <label>
                Game
                <select
                  value={createGameType}
                  onChange={(e) => setCreateGameType(e.target.value)}
                >
                  {GAME_TYPES.map((g) => (
                    <option key={g} value={g}>
                      {g === 'Poker' ? "Texas Hold'em" : g}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Room name
                <input
                  value={createRoomName}
                  onChange={(e) => setCreateRoomName(e.target.value)}
                  placeholder={`${createGameType} table`}
                  maxLength={32}
                />
              </label>
              <button type="submit" className="create" disabled={!connected || Boolean(matchingGame)}>
                Create · {stake}
              </button>
            </form>
          </section>

          <SiteFooter />
        </>
      )}

      {currentRoom && (
        <section className="room-stage">
          <header className="room-chrome">
            <div className="room-chrome-main">
              <div className="room-chrome-title">
                <strong>{currentRoom.gameType}</strong>
                <span className="muted">
                  {currentRoom.name} · {currentRoom.occupancy}/{currentRoom.tableSeats || 5}
                  {currentRoom.stake ? ` · ${currentRoom.stake}` : ''}
                  {!connected && ' · Reconnecting…'}
                  {isSkmLike && roundPhase === 'dealt' && ' · In play'}
                  {isSkmLike && roundPhase === 'drawing' && ' · Hit or Stay'}
                  {isSkmLike && roundPhase === 'ready' && ' · Showdown'}
                  {isSkmLike && roundPhase === 'waiting' && ' · Waiting'}
                  {isHoldem && roundPhase && roundPhase !== 'waiting' && ` · ${roundPhase}`}
                  {currentRoom.gameType === 'Ludo' && currentRoom.ludo?.turnPlayerId === socket.id && ' · Your turn'}
                </span>
              </div>
              <div className={`status compact ${connected ? 'online' : ''}`}>
                <span className="dot" />
                {connected ? 'Live' : '…'}
              </div>
            </div>

            {(isSkmLike && (rules.usesDealerRotation || rules.usesCommission || rules.usesPot)) && (
              <div className="room-chrome-stats">
                {rules.usesDealerRotation && (
                  <div className="stat compact">
                    <span>{currentRoom.versusBank ? 'Bank' : 'Dealer'}</span>
                    <strong>
                      {currentRoom.versusBank
                        ? currentRoom.bankRoundLabel ||
                          `R${currentRoom.bankRound || (currentRoom.dealerRotationCount || 0) + 1}/${currentRoom.bankRoundsLimit || currentRoom.dealerRotationLimit || 5}`
                        : `${currentRoom.dealerRotationCount}/${currentRoom.dealerRotationLimit || 5}`}
                    </strong>
                  </div>
                )}
                {currentRoom.versusBank && currentRoom.bankerName && (
                  <div className="stat compact">
                    <span>Banker</span>
                    <strong>{currentRoom.bankerName}</strong>
                  </div>
                )}
                {currentRoom.versusBank && (
                  <div className="stat compact">
                    <span>Left</span>
                    <strong>
                      {currentRoom.bankRoundsRemaining ??
                        Math.max(
                          0,
                          (currentRoom.bankRoundsLimit || currentRoom.dealerRotationLimit || 5) -
                            (currentRoom.dealerRotationCount || 0),
                        )}
                    </strong>
                  </div>
                )}
                {rules.usesPot && (
                  <div className="stat compact">
                    <span>{currentRoom.versusBank ? 'Vs Bank' : 'Pot'}</span>
                    <strong>
                      $
                      {Number(
                        currentRoom.versusBank
                          ? currentRoom.totalAgainstBank ?? currentRoom.pot
                          : currentRoom.pot || 0,
                      ).toFixed(0)}
                    </strong>
                  </div>
                )}
              </div>
            )}

            {isHoldem && (
              <div className="room-chrome-stats">
                <div className="stat compact">
                  <span>Pot</span>
                  <strong>${Number(currentRoom.pot || 0).toFixed(0)}</strong>
                </div>
                <div className="stat compact">
                  <span>Blinds</span>
                  <strong>
                    ${currentRoom.blinds?.small || 5}/{currentRoom.blinds?.big || 10}
                  </strong>
                </div>
                <div className="stat compact">
                  <span>Street</span>
                  <strong>{(roundPhase || 'waiting').toUpperCase()}</strong>
                </div>
              </div>
            )}

            {currentRoom.gameType === 'Ludo' && (
              <div className="room-chrome-stats">
                <div className="stat compact">
                  <span>Turn</span>
                  <strong>
                    {currentRoom.players?.find((p) => p.id === currentRoom.ludo?.turnPlayerId)?.name ||
                      '—'}
                  </strong>
                </div>
                <div className="stat compact">
                  <span>Dice</span>
                  <strong>{currentRoom.ludo?.lastRoll ?? '—'}</strong>
                </div>
              </div>
            )}

            <button type="button" className="ghost history-btn" onClick={() => setHistoryOpen(true)}>
              History
            </button>
            <button
              type="button"
              className="ghost mute-btn"
              onClick={onToggleMute}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? 'Unmute' : 'Sound'}
            </button>
            <button type="button" className="danger leave-btn" onClick={leaveRoom}>
              Leave
            </button>
          </header>

          {error && <p className="error room-error">{error}</p>}
          {rejoining && <p className="muted room-error">Restoring your seat…</p>}

          <div className="room-table-area">
            {isHoldem && (
              <PokerTable
                room={currentRoom}
                socketId={socket.id}
                onStartRound={startRound}
                onFold={pokerFold}
                onCheck={pokerCheck}
                onCall={pokerCall}
                onRaise={pokerRaise}
              />
            )}

            {isSkmLike && (
              <GameTable
                room={currentRoom}
                socketId={socket.id}
                isDealer={isDealer}
                onStartRound={startRound}
                onBet={placeBet}
                onShowdown={showdown}
                onHit={hit}
                onStay={stay}
                onForfeit={forfeit}
              />
            )}

            {currentRoom.gameType === 'Ludo' && (
              <LudoBoard
                room={currentRoom}
                socketId={socket.id}
                onRoll={rollDice}
                onMove={moveToken}
              />
            )}
          </div>
        </section>
      )}

      <GameHistory
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        entries={history}
        socketId={socket.id}
      />
    </div>
  );
}

export default App;
