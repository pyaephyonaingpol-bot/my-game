import { useEffect, useRef, useState } from 'react';
import { socket, SOCKET_URL } from './socket';
import { GameTable } from './components/GameTable';
import { GameHistory } from './components/GameHistory';
import { fx, isMuted, toggleMuted, unlockAudio } from './fx';
import './App.css';

const GAME_TYPES = ['Shan Koe Mee', 'Koe Mee', 'Poker', 'Ludo'];
const ROOM_SESSION_KEY = 'roomSession';

const GAME_META = {
  'Shan Koe Mee': { emoji: '🀄', hint: 'vs Bank · Natural 8/9 · Suit ♠>♥>♦>♣ · Tap cards to squeeze' },
  'Koe Mee': { emoji: '🎴', hint: '3-card showdown — 9 is highest' },
  Poker: { emoji: '♠', hint: '5-card poker · 5 seats' },
  Ludo: { emoji: '🎲', hint: 'Race to home with 2–4 players' },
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
  const [connected, setConnected] = useState(socket.connected);
  const [currentRoom, setCurrentRoom] = useState(null);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('playerName') || '');
  const [error, setError] = useState('');
  const [matchingGame, setMatchingGame] = useState('');
  const [rejoining, setRejoining] = useState(() => Boolean(readRoomSession()?.roomId));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(() => readHistory(readRoomSession()?.roomId));
  const [muted, setMutedState] = useState(() => isMuted());
  const pendingActionRef = useRef(null);
  const lastEmitRef = useRef(null);
  const lastShowdownSig = useRef('');

  useEffect(() => {
    const persistRoomSession = (room) => {
      writeRoomSession({
        roomId: room.id,
        playerName: playerName.trim() || localStorage.getItem('playerName') || '',
        gameType: room.gameType || '',
      });
    };

    const tryRejoin = () => {
      const session = readRoomSession();
      if (!session?.roomId) {
        setRejoining(false);
        return;
      }
      setRejoining(true);
      socket.emit('room:rejoin', {
        roomId: session.roomId,
        playerName: session.playerName || playerName.trim(),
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
        const session = readRoomSession();
        if (session?.roomId) {
          if (lastEmitRef.current && !pendingActionRef.current) {
            pendingActionRef.current = lastEmitRef.current;
          }
          setRejoining(true);
          setError('Reconnecting to your table…');
          socket.emit('room:rejoin', {
            roomId: session.roomId,
            playerName: session.playerName || playerName.trim(),
          });
          return;
        }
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
        return next;
      });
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

    if (!socket.connected) {
      socket.connect();
    } else {
      tryRejoin();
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
      return next;
    });
  }, [currentRoom]);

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
    socket.emit('match:quickJoin', { gameType, playerName: playerName.trim() });
  };

  const leaveRoom = () => {
    if (!socket) return;
    setError('');
    writeRoomSession(null);
    pendingActionRef.current = null;
    socket.emit('room:leave');
  };

  const placeBet = (amount) => emitGame('game:bet', { amount });
  const startRound = () => emitGame('game:startRound');
  const showdown = () => emitGame('game:deal');
  const hit = () => emitGame('game:hit');
  const stay = () => emitGame('game:stay');
  const forfeit = () => emitGame('game:forfeit');
  const rollDice = () => emitGame('game:roll');

  const onToggleMute = () => {
    const next = toggleMuted();
    setMutedState(next);
    if (!next) unlockAudio();
  };

  const rules = currentRoom?.rules || {};
  const isDealer = Boolean(rules.usesDealerRotation && currentRoom?.dealerId === socket.id);
  const roundPhase = currentRoom?.roundPhase || 'waiting';
  const cardsPerPlayer = rules.cardsPerPlayer || 0;
  const isCardGame = rules.usesShowdown && cardsPerPlayer > 0;

  return (
    <div className={`app ${currentRoom ? 'app--in-room' : ''}`}>
      {!currentRoom && (
        <>
          <header className="topbar">
            <div>
              <h1>Game Platform</h1>
              <p className="subtitle">Choose a game and we’ll seat you at an open table.</p>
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
              />
            </label>
          </header>

          {error && <p className="error">{error}</p>}

          {rejoining && !currentRoom && (
            <p className="muted">Reconnecting to your table…</p>
          )}

          <h2 className="section-title">Play now</h2>
          <div className="games">
            {GAME_TYPES.map((game) => (
              <article
                key={game}
                className="game-card"
                onClick={() => quickJoin(game)}
              >
                <div className="emoji">{GAME_META[game].emoji}</div>
                <h3>{game}</h3>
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
                  {matchingGame === game ? 'Finding table…' : 'Quick Join'}
                </button>
              </article>
            ))}
          </div>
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
                  {!connected && ' · Reconnecting…'}
                  {isCardGame && roundPhase === 'dealt' && ' · In play'}
                  {isCardGame && roundPhase === 'drawing' && ' · Hit or Stay'}
                  {isCardGame && roundPhase === 'ready' && ' · Showdown'}
                  {isCardGame && roundPhase === 'waiting' && ' · Waiting'}
                </span>
              </div>
              <div className={`status compact ${connected ? 'online' : ''}`}>
                <span className="dot" />
                {connected ? 'Live' : '…'}
              </div>
            </div>

            {(rules.usesDealerRotation || rules.usesCommission || rules.usesPot) && (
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
            {isCardGame && (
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
              <div className="ludo-stage">
                <div className="table-actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={
                      currentRoom.ludo?.turnPlayerId !== socket.id || currentRoom.ludo?.winnerId
                    }
                    onClick={rollDice}
                  >
                    Roll dice
                  </button>
                  <span className="muted">
                    {currentRoom.ludo?.lastRoll
                      ? `Last roll: ${currentRoom.ludo.lastRoll}`
                      : 'No dealer rotation in Ludo — take turns rolling.'}
                  </span>
                </div>
                <ul className="player-list">
                  {currentRoom.players?.map((player) => (
                    <li key={player.id}>
                      <span>
                        {player.name}
                        {player.isTurn ? ' · Turn' : ''}
                        {player.id === socket.id ? ' (you)' : ''}
                        {typeof player.position === 'number' ? ` · space ${player.position}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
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
