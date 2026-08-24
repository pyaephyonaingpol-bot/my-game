import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../socket';
import { CardBack, CardFace } from './Card';
import './GameTable.css';

const TABLE_SEAT_COUNT = 5;
const DEAL_FLY_MS = 420;

/** Visual seat positions around the table (rotated so "you" sit at bottom). */
const VISUAL_SEAT_STYLES = [
  { left: '50%', top: '82%', transform: 'translate(-50%, -50%)' },
  { left: '10%', top: '64%', transform: 'translate(-50%, -50%)' },
  { left: '10%', top: '24%', transform: 'translate(-50%, -50%)' },
  { left: '50%', top: '10%', transform: 'translate(-50%, -50%)' },
  { left: '90%', top: '44%', transform: 'translate(-50%, -50%)' },
];

function visualSeatIndex(seatIndex, mySeatIndex) {
  if (seatIndex == null) return null;
  if (mySeatIndex == null) return seatIndex;
  return (seatIndex - mySeatIndex + TABLE_SEAT_COUNT) % TABLE_SEAT_COUNT;
}

function seatStyleFor(seatIndex, mySeatIndex) {
  const visual = visualSeatIndex(seatIndex, mySeatIndex);
  if (visual == null) return VISUAL_SEAT_STYLES[0];
  return VISUAL_SEAT_STYLES[visual];
}

export function GameTable({
  room,
  socketId,
  isDealer,
  onStartRound,
  onBet,
  onShowdown,
}) {
  const [flyingCards, setFlyingCards] = useState([]);
  const [seatCards, setSeatCards] = useState({});
  const [deckOffset, setDeckOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const tableRef = useRef(null);

  const roundPhase = room.roundPhase || 'waiting';
  const cardsPerPlayer = room.rules?.cardsPerPlayer || 0;
  const myPlayer = room.players?.find((p) => p.id === socketId);
  const mySeatIndex = myPlayer?.seatIndex;
  const revealed = Boolean(room.revealed) || Boolean(room.lastShowdown?.winnerIds?.length);

  const playDeliveries = useCallback((deliveries) => {
    if (!deliveries?.length) return;

    setSeatCards({});
    setFlyingCards([]);

    deliveries.forEach((delivery) => {
      const flyId = `${delivery.playerId}-${delivery.cardIndex}-${delivery.delayMs}`;
      const timer = setTimeout(() => {
        setFlyingCards((prev) => [
          ...prev,
          {
            id: flyId,
            seatIndex: delivery.seatIndex,
            card: delivery.card,
            cardIndex: delivery.cardIndex,
            isMine: delivery.playerId === socketId,
          },
        ]);

        setTimeout(() => {
          setFlyingCards((prev) => prev.filter((c) => c.id !== flyId));
          setSeatCards((prev) => {
            const key = delivery.seatIndex;
            const next = [...(prev[key] || []), delivery.card];
            return { ...prev, [key]: next };
          });
        }, DEAL_FLY_MS);
      }, delivery.delayMs);

      return () => clearTimeout(timer);
    });
  }, [socketId]);

  useEffect(() => {
    const onCardsDealt = (payload) => playDeliveries(payload.deliveries);
    const onRoundStarted = (payload) => playDeliveries(payload.deliveries);

    socket.on('game:cardsDealt', onCardsDealt);
    socket.on('game:roundStarted', onRoundStarted);

    return () => {
      socket.off('game:cardsDealt', onCardsDealt);
      socket.off('game:roundStarted', onRoundStarted);
    };
  }, [playDeliveries]);

  useEffect(() => {
    if (roundPhase === 'waiting' && !room.myHand) {
      setSeatCards({});
      setFlyingCards([]);
      setDeckOffset({ x: 0, y: 0 });
    }
  }, [roundPhase, room.myHand]);

  const onDeckPointerDown = (e) => {
    if (roundPhase !== 'waiting') return;
    setIsDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      ox: deckOffset.x,
      oy: deckOffset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onDeckPointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setDeckOffset({
      x: Math.max(-48, Math.min(48, dragStart.current.ox + dx)),
      y: Math.max(-36, Math.min(36, dragStart.current.oy + dy)),
    });
  };

  const onDeckPointerUp = (e) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const getSeatCards = (seatIndex, playerId) => {
    const animated = seatCards[seatIndex];
    if (animated?.length) return animated;

    const handInfo = room.playerHands?.find((h) => h.seatIndex === seatIndex);
    if (handInfo?.cards) return handInfo.cards;

    if (playerId === socketId && room.myHand?.cards) return room.myHand.cards;

    const count = handInfo?.cardCount || 0;
    if (count > 0 && roundPhase === 'dealt') {
      return Array(count).fill('back');
    }

    return [];
  };

  const showFace = (playerId, cards) => {
    if (!cards.length) return false;
    if (cards[0] === 'back') return false;
    if (playerId === socketId) return true;
    if (revealed) return true;
    return false;
  };

  const seatSlots =
    room.seatSlots?.length === TABLE_SEAT_COUNT
      ? room.seatSlots
      : Array.from({ length: TABLE_SEAT_COUNT }, (_, seatIndex) => ({
          seatIndex,
          playerId: null,
          playerName: null,
          occupied: false,
        }));

  return (
    <div className="game-table-wrap">
      <div className="game-table" ref={tableRef}>
        <div className="table-surface" />

        <div
          className={`table-deck ${isDragging ? 'dragging' : ''} ${roundPhase === 'waiting' ? 'ready' : ''}`}
          style={{
            transform: `translate(calc(-50% + ${deckOffset.x}px), calc(-50% + ${deckOffset.y}px))`,
          }}
          onPointerDown={onDeckPointerDown}
          onPointerMove={onDeckPointerMove}
          onPointerUp={onDeckPointerUp}
          onPointerCancel={onDeckPointerUp}
        >
          <CardBack className="deck-card deck-card-1" />
          <CardBack className="deck-card deck-card-2" />
          <CardBack className="deck-card deck-card-3" />
          <span className="deck-label">
            {roundPhase === 'waiting' ? 'Drag deck · Deal' : 'Dealing…'}
          </span>
        </div>

        {flyingCards.map((fly) => {
          const style = seatStyleFor(fly.seatIndex, mySeatIndex);
          return (
            <div
              key={fly.id}
              className={`flying-card ${fly.isMine ? 'face-up' : 'face-down'}`}
              style={{
                '--to-left': style.left,
                '--to-top': style.top,
                '--to-transform': style.transform,
                '--card-index': fly.cardIndex,
              }}
            >
              {fly.isMine ? <CardFace card={fly.card} /> : <CardBack />}
            </div>
          );
        })}

        {seatSlots.map((slot) => {
          const visual = visualSeatIndex(slot.seatIndex, mySeatIndex);
          const pos = VISUAL_SEAT_STYLES[visual ?? slot.seatIndex];
          const cards = getSeatCards(slot.seatIndex, slot.playerId);
          const faceUp = showFace(slot.playerId, cards);
          const isWinner =
            revealed &&
            room.lastShowdown?.winnerIds?.includes(slot.playerId);

          const playerRecord = room.players?.find((p) => p.id === slot.playerId);
          const isBotSeat = Boolean(playerRecord?.isBot);

          return (
            <div
              key={slot.seatIndex}
              className={`table-seat ${slot.occupied ? 'occupied' : 'empty'} ${slot.playerId === socketId ? 'self' : ''} ${isWinner ? 'winner' : ''} ${isBotSeat ? 'bot-seat' : ''}`}
              style={{ left: pos.left, top: pos.top, transform: pos.transform }}
            >
              <div className="seat-avatar">
                {slot.occupied ? slot.playerName?.slice(0, 2).toUpperCase() : '—'}
              </div>
              <div className="seat-name">
                {slot.occupied ? (
                  <>
                    {slot.playerName}
                    {isBotSeat && ' · AI'}
                    {playerRecord?.isDealer && ' · D'}
                    {slot.playerId === socketId && ' (you)'}
                  </>
                ) : (
                  'Open seat'
                )}
              </div>
              {cards.length > 0 && (
                <div className="seat-hand">
                  {cards.map((card, i) =>
                    faceUp && card !== 'back' ? (
                      <CardFace key={`${slot.seatIndex}-${i}`} card={card} className="seat-card" />
                    ) : (
                      <CardBack key={`${slot.seatIndex}-${i}`} className="seat-card" />
                    ),
                  )}
                </div>
              )}
              {slot.occupied && (
                <div className="seat-balance">
                  ${Number(room.players?.find((p) => p.id === slot.playerId)?.balance || 0).toFixed(2)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="table-controls">
        {roundPhase === 'waiting' && (
          <button type="button" className="primary" disabled={!isDealer} onClick={onStartRound}>
            Deal {cardsPerPlayer} cards to seats
          </button>
        )}
        {roundPhase === 'dealt' && (
          <>
            <button type="button" className="ghost" onClick={() => onBet(10)}>Bet $10</button>
            <button type="button" className="ghost" onClick={() => onBet(50)}>Bet $50</button>
            <button type="button" className="primary" disabled={!isDealer} onClick={onShowdown}>
              Showdown
            </button>
          </>
        )}
        {room.myHand?.label && roundPhase === 'dealt' && (
          <span className="hand-label-inline">Your hand: {room.myHand.label}</span>
        )}
      </div>
    </div>
  );
}
