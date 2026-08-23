import { useEffect, useMemo, useState } from 'react';
import { socket } from './socket';
import './App.css';

const GAME_TYPES = ['Shan Koe Mee', 'Koe Mee', 'Poker', 'Ludo'];

const GAME_META = {
  'Shan Koe Mee': { emoji: '🀄', hint: 'Classic 2–3 card showdown' },
  'Koe Mee': { emoji: '🎴', hint: '3-card showdown — 9 is highest' },
  Poker: { emoji: '♠', hint: 'Tables for Texas-style play' },
  Ludo: { emoji: '🎲', hint: 'Race to home with 2–4 players' },
};

function groupRoomsByGame(rooms) {
  const grouped = Object.fromEntries(GAME_TYPES.map((game) => [game, []]));
  for (const room of rooms) {
    if (grouped[room.gameType]) {
      grouped[room.gameType].push(room);
    }
  }
  for (const game of GAME_TYPES) {
    grouped[game].sort((a, b) => {
      if (a.isFull !== b.isFull) return a.isFull ? 1 : -1;
      return b.playerCount - a.playerCount;
    });
  }
  return grouped;
}

function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [rooms, setRooms] = useState([]);
  const [currentRoom, setCurrentRoom] = useState(null);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('playerName') || '');
  const [error, setError] = useState('');
  const [matchingGame, setMatchingGame] = useState('');
  const [joiningRoomId, setJoiningRoomId] = useState('');
  const [quickJoinGame, setQuickJoinGame] = useState(GAME_TYPES[0]);

  const roomsByGame = useMemo(() => groupRoomsByGame(rooms), [rooms]);
  const openRoomCount = useMemo(() => rooms.filter((r) => !r.isFull).length, [rooms]);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      socket.emit('rooms:list');
    };
    const onDisconnect = () => setConnected(false);
    const onRoomsUpdate = (list) => setRooms(list);
    const onCreated = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
      setJoiningRoomId('');
    };
    const onJoined = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
      setJoiningRoomId('');
    };
    const onLeft = () => setCurrentRoom(null);
    const onState = (room) => setCurrentRoom(room);
    const onError = ({ message }) => {
      setMatchingGame('');
      setJoiningRoomId('');
      setError(message || 'Something went wrong.');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('rooms:update', onRoomsUpdate);
    socket.on('room:created', onCreated);
    socket.on('room:joined', onJoined);
    socket.on('match:joined', onJoined);
    socket.on('room:left', onLeft);
    socket.on('room:state', onState);
    socket.on('room:error', onError);

    if (!socket.connected) {
      socket.connect();
    } else {
      socket.emit('rooms:list');
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('rooms:update', onRoomsUpdate);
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

  const canJoin = connected && !currentRoom && !matchingGame && !joiningRoomId;

  const quickJoin = (gameType) => {
    if (!socket || !canJoin) return;
    setError('');
    setMatchingGame(gameType);
    socket.emit('match:quickJoin', { gameType, playerName: playerName.trim() });
  };

  const joinRoom = (roomId) => {
    if (!socket || !canJoin) return;
    setError('');
    setJoiningRoomId(roomId);
    socket.emit('room:join', { roomId, playerName: playerName.trim() });
  };

  const leaveRoom = () => {
    if (!socket) return;
    setError('');
    socket.emit('room:leave');
  };

  const refreshRooms = () => {
    if (!socket?.connected) return;
    socket.emit('rooms:list');
  };

  const placeBet = (amount) => {
    setError('');
    socket.emit('game:bet', { amount });
  };

  const endRound = (winnerId) => {
    setError('');
    socket.emit('game:endRound', { winnerId });
  };

  const rollDice = () => {
    setError('');
    socket.emit('game:roll');
  };

  const dealKoeMee = () => {
    setError('');
    socket.emit('game:deal');
  };

  const rules = currentRoom?.rules || {};
  const isDealer = Boolean(rules.usesDealerRotation && currentRoom?.dealerId === socket.id);
  const canSettle =
    !rules.usesShowdown && (rules.usesDealerRotation ? isDealer : Boolean(rules.usesPot));

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Game Platform</h1>
          <p className="subtitle">
            Browse open tables or quick join — friends can pick the same room and join together.
          </p>
        </div>
        <div className={`status ${connected ? 'online' : ''}`}>
          <span className="dot" />
          {connected ? 'Connected to :5000' : 'Connecting…'}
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

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!currentRoom && (
        <section className="quick-join-hero panel">
          <div className="quick-join-copy">
            <h2>Quick Join</h2>
            <p className="muted">
              Skip the lobby — we&apos;ll seat you at the best open table for your game.
              {openRoomCount > 0
                ? ` ${openRoomCount} table${openRoomCount === 1 ? '' : 's'} available now.`
                : ' No open tables yet — we&apos;ll create one for you.'}
            </p>
          </div>
          <div className="quick-join-controls">
            <label className="quick-join-field">
              Game
              <select
                value={quickJoinGame}
                onChange={(e) => setQuickJoinGame(e.target.value)}
                disabled={!canJoin}
              >
                {GAME_TYPES.map((game) => (
                  <option key={game} value={game}>
                    {GAME_META[game].emoji} {game}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="quick-join-btn"
              disabled={!canJoin}
              onClick={() => quickJoin(quickJoinGame)}
            >
              {matchingGame === quickJoinGame ? 'Finding table…' : 'Quick Join'}
            </button>
          </div>
        </section>
      )}

      {!currentRoom && (
        <section className="lobby panel">
          <div className="lobby-head">
            <h2 className="section-title">Active tables</h2>
            <button type="button" className="ghost" onClick={refreshRooms} disabled={!connected}>
              Refresh
            </button>
          </div>

          {GAME_TYPES.map((game) => {
            const gameRooms = roomsByGame[game];
            return (
              <div key={game} className="game-section">
                <div className="game-section-head">
                  <span className="game-section-emoji">{GAME_META[game].emoji}</span>
                  <div>
                    <h3>{game}</h3>
                    <p className="muted">{GAME_META[game].hint}</p>
                  </div>
                  <button
                    type="button"
                    className="ghost game-quick-join"
                    disabled={!canJoin}
                    onClick={() => quickJoin(game)}
                  >
                    {matchingGame === game ? 'Joining…' : 'Quick Join'}
                  </button>
                </div>

                {gameRooms.length === 0 ? (
                  <p className="empty game-empty">No active tables — use Quick Join to start one.</p>
                ) : (
                  <ul className="room-list">
                    {gameRooms.map((room) => (
                      <li key={room.id} className={`room-row ${room.isFull ? 'full' : 'open'}`}>
                        <div>
                          <strong>{room.name}</strong>
                          <span className="muted">Table #{room.id}</span>
                        </div>
                        <div>
                          <span className={`occupancy ${room.isFull ? 'full' : ''}`}>
                            {room.occupancy}
                          </span>
                          <span className={`vacancy-badge ${room.status}`}>{room.vacancyLabel}</span>
                        </div>
                        <button
                          type="button"
                          className="primary join-btn"
                          disabled={!canJoin || room.isFull || joiningRoomId === room.id}
                          onClick={() => joinRoom(room.id)}
                        >
                          {joiningRoomId === room.id ? 'Joining…' : room.isFull ? 'Full' : 'Join'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </section>
      )}

      {currentRoom && (
        <section className="panel current-room">
          <div className="room-head">
            <div>
              <h2 className="section-title">You are in {currentRoom.name}</h2>
              <p className="muted">
                {currentRoom.gameType} · {currentRoom.occupancy} players · Table #{currentRoom.id}
              </p>
              <p className="muted share-hint">
                Share this table ID with friends so they can join the same room:{' '}
                <code>{currentRoom.id}</code>
              </p>
            </div>
            <button type="button" className="danger" onClick={leaveRoom}>
              Leave room
            </button>
          </div>
          {(rules.usesDealerRotation || rules.usesCommission || rules.usesPot) && (
            <div className="stats">
              {rules.usesDealerRotation && (
                <div className="stat">
                  <span>Dealer rotation</span>
                  <strong>
                    {currentRoom.dealerRotationCount}/{currentRoom.dealerRotationLimit || 5}
                  </strong>
                </div>
              )}
              {rules.usesCommission && (
                <div className="stat">
                  <span>Total commission</span>
                  <strong>${Number(currentRoom.totalCommission || 0).toFixed(2)}</strong>
                </div>
              )}
              {rules.usesPot && (
                <div className="stat">
                  <span>Pot</span>
                  <strong>${Number(currentRoom.pot || 0).toFixed(2)}</strong>
                </div>
              )}
            </div>
          )}
          {currentRoom.gameType === 'Ludo' && (
            <div className="table-actions">
              <button
                type="button"
                className="primary"
                disabled={currentRoom.ludo?.turnPlayerId !== socket.id || currentRoom.ludo?.winnerId}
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
          )}
          {rules.usesPot && (
            <div className="table-actions">
              <button type="button" className="ghost" onClick={() => placeBet(10)}>
                Bet $10
              </button>
              <button type="button" className="ghost" onClick={() => placeBet(50)}>
                Bet $50
              </button>
              {rules.usesShowdown && (
                <button type="button" className="primary" disabled={!isDealer} onClick={dealKoeMee}>
                  Deal 3-card showdown
                </button>
              )}
            </div>
          )}
          {currentRoom.lastShowdown?.hands?.length > 0 && (
            <ul className="player-list">
              {currentRoom.lastShowdown.hands.map((hand) => (
                <li key={hand.playerId}>
                  <span>
                    {hand.playerName}: {hand.cards.join(' ')} · {hand.label}
                    {hand.won ? ' · Winner' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ul className="player-list">
            {currentRoom.players?.map((player) => (
              <li key={player.id}>
                <span>
                  {player.name}
                  {player.isDealer ? ' · Dealer' : ''}
                  {player.isTurn ? ' · Turn' : ''}
                  {player.id === socket.id ? ' (you)' : ''}
                  {typeof player.position === 'number' && currentRoom.gameType === 'Ludo'
                    ? ` · space ${player.position}`
                    : ''}
                </span>
                <span>
                  {currentRoom.gameType !== 'Ludo' && `$${Number(player.balance || 0).toFixed(2)}`}
                  {canSettle && (
                    <>
                      {' '}
                      <button type="button" className="primary" onClick={() => endRound(player.id)}>
                        Winner
                      </button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default App;
