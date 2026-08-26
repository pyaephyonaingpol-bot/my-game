import { useEffect, useState } from 'react';
import { socket, SOCKET_URL } from './socket';
import { GameTable } from './components/GameTable';
import { CardFace } from './components/Card';
import './App.css';

const GAME_TYPES = ['Shan Koe Mee', 'Koe Mee', 'Poker', 'Ludo'];

const GAME_META = {
  'Shan Koe Mee': { emoji: '🀄', hint: 'Player vs Bank · Deal 2 · Hit/Stay' },
  'Koe Mee': { emoji: '🎴', hint: '3-card showdown — 9 is highest' },
  Poker: { emoji: '♠', hint: '5-card poker · 5 seats' },
  Ludo: { emoji: '🎲', hint: 'Race to home with 2–4 players' },
};

function HandDisplay({ cards, label, compact = false }) {
  if (!cards?.length) return null;
  return (
    <div className={`hand-display ${compact ? 'compact' : ''}`}>
      <div className="card-row">
        {cards.map((card) => (
          <CardFace key={card} card={card} />
        ))}
      </div>
      {label && <span className="hand-label">{label}</span>}
    </div>
  );
}

function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [currentRoom, setCurrentRoom] = useState(null);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('playerName') || '');
  const [error, setError] = useState('');
  const [matchingGame, setMatchingGame] = useState('');

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onCreated = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
    };
    const onJoined = ({ room }) => {
      setCurrentRoom(room);
      setMatchingGame('');
    };
    const onLeft = () => setCurrentRoom(null);
    const onState = (room) => setCurrentRoom(room);
    const onError = ({ message }) => {
      setMatchingGame('');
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
    <div className="app">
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

      <h2 className="section-title">Play now</h2>
      <div className="games">
        {GAME_TYPES.map((game) => (
          <article
            key={game}
            className={`game-card ${currentRoom?.gameType === game ? 'active' : ''}`}
            onClick={() => quickJoin(game)}
          >
            <div className="emoji">{GAME_META[game].emoji}</div>
            <h3>{game}</h3>
            <p>{GAME_META[game].hint}</p>
            <button
              type="button"
              className="create"
              disabled={!connected || Boolean(currentRoom) || Boolean(matchingGame)}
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

      {currentRoom && (
        <section className="panel current-room">
          <div className="room-head">
            <div>
              <h2 className="section-title">You are in {currentRoom.name}</h2>
              <p className="muted">
                {currentRoom.gameType} · {currentRoom.occupancy} players ·{' '}
                {currentRoom.tableSeats || 5} seats
                {isCardGame && roundPhase === 'dealt' && ' · Round in progress'}
                {isCardGame && roundPhase === 'drawing' && ' · Hit or Stay'}
                {isCardGame && roundPhase === 'ready' && ' · Ready for showdown'}
                {isCardGame && roundPhase === 'waiting' && ' · Waiting for next round'}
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
                  <span>{currentRoom.versusBank ? 'Bank rounds' : 'Dealer rotation'}</span>
                  <strong>
                    {currentRoom.versusBank
                      ? currentRoom.bankRoundLabel ||
                        `Round ${currentRoom.bankRound || (currentRoom.dealerRotationCount || 0) + 1}/${currentRoom.bankRoundsLimit || currentRoom.dealerRotationLimit || 5}`
                      : `${currentRoom.dealerRotationCount}/${currentRoom.dealerRotationLimit || 5}`}
                  </strong>
                </div>
              )}
              {currentRoom.versusBank && (
                <div className="stat">
                  <span>Rounds left</span>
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
              {currentRoom.versusBank && currentRoom.bankerName && (
                <div className="stat">
                  <span>Current Bank</span>
                  <strong>{currentRoom.bankerName}</strong>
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
                  <span>{currentRoom.versusBank ? 'Total vs Bank' : 'Pot'}</span>
                  <strong>
                    $
                    {Number(
                      currentRoom.versusBank
                        ? currentRoom.totalAgainstBank ?? currentRoom.pot
                        : currentRoom.pot || 0,
                    ).toFixed(2)}
                  </strong>
                </div>
              )}
            </div>
          )}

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
            />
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

          {currentRoom.lastShowdown?.hands?.length > 0 && (
            <div className="showdown-results">
              <h3 className="hand-title">
                {currentRoom.lastShowdown.versusBank ? 'Last vs Bank results' : 'Last showdown'}
              </h3>
              {currentRoom.lastShowdown.versusBank && (
                <p className="muted">
                  Bank {currentRoom.lastShowdown.bankerName}
                  {currentRoom.lastShowdown.bankLabel
                    ? ` · ${currentRoom.lastShowdown.bankLabel} (${currentRoom.lastShowdown.bankPoints})`
                    : ''}
                  {' · '}
                  players won {currentRoom.lastShowdown.playerWins ?? 0}, Bank took{' '}
                  {currentRoom.lastShowdown.bankWins ?? 0}
                </p>
              )}
              <ul className="player-list showdown-list">
                {currentRoom.lastShowdown.hands.map((hand) => (
                  <li
                    key={hand.playerId}
                    className={hand.won ? 'winner-row' : hand.isBank ? 'bank-row' : ''}
                  >
                    <div className="player-hand-row">
                      <span className="player-name">
                        {hand.playerName}
                        {hand.isBank ? ' · BANK' : ''}
                        {hand.resultLabel && !hand.isBank ? ` · ${hand.resultLabel}` : ''}
                        {hand.won && !hand.resultLabel ? ' · Winner' : ''}
                      </span>
                      <HandDisplay cards={hand.cards} label={hand.label} compact />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isCardGame && (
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
                    {currentRoom.gameType !== 'Ludo' &&
                      `$${Number(player.balance || 0).toFixed(2)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default App;
