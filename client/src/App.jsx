import { useEffect, useState } from 'react';
import { socket, SOCKET_URL } from './socket';
import { GameTable } from './components/GameTable';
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

function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [currentRoom, setCurrentRoom] = useState(null);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('playerName') || '');
  const [error, setError] = useState('');
  const [matchingGame, setMatchingGame] = useState('');
  const [rejoining, setRejoining] = useState(() => Boolean(readRoomSession()?.roomId));

  useEffect(() => {
    const persistRoomSession = (room) => {
      writeRoomSession({
        roomId: room.id,
        playerName: playerName.trim() || localStorage.getItem('playerName') || '',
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
    };
    const onJoined = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
      setRejoining(false);
      setError('');
      persistRoomSession(room);
    };
    const onLeft = () => {
      setCurrentRoom(null);
      setRejoining(false);
      writeRoomSession(null);
    };
    const onState = (room) => {
      setCurrentRoom(room);
      setRejoining(false);
      setError('');
      persistRoomSession(room);
    };
    const onError = ({ message }) => {
      setMatchingGame('');
      setRejoining(false);
      if (message?.includes('Could not restore your seat') || message?.includes('Room not found')) {
        writeRoomSession(null);
        setCurrentRoom(null);
      }
      setError(message || 'Something went wrong.');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:created', onCreated);
    socket.on('room:joined', onJoined);
    socket.on('match:joined', onJoined);
    socket.on('room:left', onLeft);
    socket.on('room:state', onState);
    socket.on('room:error', onError);

    if (!socket.connected) {
      socket.connect();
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
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('playerName', playerName);
  }, [playerName]);

  const quickJoin = (gameType) => {
    if (!socket || currentRoom || matchingGame) return;
    setError('');
    setMatchingGame(gameType);
    socket.emit('match:quickJoin', { gameType, playerName: playerName.trim() });
  };

  const leaveRoom = () => {
    if (!socket) return;
    setError('');
    writeRoomSession(null);
    socket.emit('room:leave');
  };

  const placeBet = (amount) => {
    setError('');
    socket.emit('game:bet', { amount });
  };

  const startRound = () => {
    setError('');
    socket.emit('game:startRound');
  };

  const showdown = () => {
    setError('');
    socket.emit('game:deal');
  };

  const hit = () => {
    setError('');
    socket.emit('game:hit');
  };

  const stay = () => {
    setError('');
    socket.emit('game:stay');
  };

  const forfeit = () => {
    setError('');
    socket.emit('game:forfeit');
  };

  const rollDice = () => {
    setError('');
    socket.emit('game:roll');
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

            <button type="button" className="danger leave-btn" onClick={leaveRoom}>
              Leave
            </button>
          </header>

          {error && <p className="error room-error">{error}</p>}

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
    </div>
  );
}

export default App;
