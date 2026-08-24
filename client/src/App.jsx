import { useEffect, useState } from 'react';
import { socket } from './socket';
import './App.css';

const GAME_TYPES = ['Shan Koe Mee', 'Koe Mee', 'Poker', 'Ludo'];

const GAME_META = {
  'Shan Koe Mee': { emoji: '🀄', hint: 'Classic 3-card showdown' },
  'Koe Mee': { emoji: '🎴', hint: '3-card showdown — 9 is highest' },
  Poker: { emoji: '♠', hint: '5-card poker hands' },
  Ludo: { emoji: '🎲', hint: 'Race to home with 2–4 players' },
};

function suitClass(cardText) {
  if (!cardText) return '';
  if (cardText.includes('♥') || cardText.includes('♦')) return 'red';
  return 'black';
}

function CardFace({ card }) {
  const rank = card.replace(/[♠♥♦♣]/g, '');
  const suit = card.replace(rank, '');
  return (
    <span className={`card-face ${suitClass(card)}`}>
      <span className="card-rank">{rank}</span>
      <span className="card-suit">{suit}</span>
    </span>
  );
}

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
                {currentRoom.gameType} · {currentRoom.occupancy} players
                {isCardGame && roundPhase === 'dealt' && ' · Round in progress'}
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

          {isCardGame && currentRoom.myHand && (
            <div className="my-hand-panel">
              <h3 className="hand-title">Your hand</h3>
              <HandDisplay cards={currentRoom.myHand.cards} label={currentRoom.myHand.label} />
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

          {isCardGame && (
            <div className="table-actions">
              {roundPhase === 'waiting' && (
                <button type="button" className="primary" disabled={!isDealer} onClick={startRound}>
                  Start round · deal {cardsPerPlayer} cards
                </button>
              )}
              {roundPhase === 'dealt' && (
                <>
                  <button type="button" className="ghost" onClick={() => placeBet(10)}>
                    Bet $10
                  </button>
                  <button type="button" className="ghost" onClick={() => placeBet(50)}>
                    Bet $50
                  </button>
                  <button type="button" className="primary" disabled={!isDealer} onClick={showdown}>
                    Showdown
                  </button>
                </>
              )}
            </div>
          )}

          {currentRoom.lastShowdown?.hands?.length > 0 && (
            <div className="showdown-results">
              <h3 className="hand-title">Last showdown</h3>
              <ul className="player-list showdown-list">
                {currentRoom.lastShowdown.hands.map((hand) => (
                  <li key={hand.playerId} className={hand.won ? 'winner-row' : ''}>
                    <div className="player-hand-row">
                      <span className="player-name">
                        {hand.playerName}
                        {hand.won ? ' · Winner' : ''}
                      </span>
                      <HandDisplay cards={hand.cards} label={hand.label} compact />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ul className="player-list">
            {currentRoom.players?.map((player) => {
              const handInfo = currentRoom.playerHands?.find((h) => h.playerId === player.id);
              return (
                <li key={player.id}>
                  <div className="player-hand-row">
                    <span>
                      {player.name}
                      {player.isDealer ? ' · Dealer' : ''}
                      {player.isTurn ? ' · Turn' : ''}
                      {player.id === socket.id ? ' (you)' : ''}
                      {typeof player.position === 'number' && currentRoom.gameType === 'Ludo'
                        ? ` · space ${player.position}`
                        : ''}
                    </span>
                    {handInfo?.cards && (
                      <HandDisplay cards={handInfo.cards} label={handInfo.label} compact />
                    )}
                    {handInfo?.cardCount > 0 && !handInfo?.cards && (
                      <span className="muted">{handInfo.cardCount} cards dealt</span>
                    )}
                  </div>
                  <span>
                    {currentRoom.gameType !== 'Ludo' && `$${Number(player.balance || 0).toFixed(2)}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export default App;
