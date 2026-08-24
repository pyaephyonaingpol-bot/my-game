import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../socket';
import { CardBack, CardFace } from './Card';
import './GameTable.css';

const TABLE_SEAT_COUNT = 5;
const DEAL_FLY_MS = 380;

/**
 * Even 5-seat layout (viewer's seat always at bottom after rotation):
 * 0 bottom, 1 lower-left, 2 upper-left, 3 top, 4 lower-right
 */
const VISUAL_SEAT_STYLES = [
  { left: '50%', top: '86%' },
  { left: '12%', top: '58%' },
  { left: '18%', top: '18%' },
  { left: '50%', top: '8%' },
  { left: '82%', top: '58%' },
];

function visualSeatIndex(seatIndex, mySeatIndex) {
  if (seatIndex == null) return 0;
  if (mySeatIndex == null) return seatIndex % TABLE_SEAT_COUNT;
  return (seatIndex - mySeatIndex + TABLE_SEAT_COUNT) % TABLE_SEAT_COUNT;
}

function seatStyleFor(seatIndex, mySeatIndex) {
  return VISUAL_SEAT_STYLES[visualSeatIndex(seatIndex, mySeatIndex)];
}

function limitCards(cards, max) {
  if (!Array.isArray(cards)) return [];
  if (!max || max <= 0) return cards.slice(0, 5);
  return cards.slice(0, max);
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
  const dealTimers = useRef([]);
  const tableRef = useRef(null);
  const dealSeq = useRef(0);

  const roundPhase = room.roundPhase || 'waiting';
  const cardsPerPlayer = room.rules?.cardsPerPlayer || 0;
  const myPlayer = room.players?.find((p) => p.id === socketId);
  const mySeatIndex = myPlayer?.seatIndex;
  const revealed = Boolean(room.revealed) || Boolean(room.lastShowdown?.winnerIds?.length);

  const clearDealTimers = useCallback(() => {
    dealTimers.current.forEach((id) => clearTimeout(id));
    dealTimers.current = [];
  }, []);

  const playDeliveries = useCallback(
    (deliveries) => {
      if (!deliveries?.length) return;

      clearDealTimers();
      const seq = (dealSeq.current += 1);
      setSeatCards({});
      setFlyingCards([]);

      deliveries.forEach((delivery) => {
        const flyId = `${seq}-${delivery.playerId}-${delivery.cardIndex}`;
        const startTimer = setTimeout(() => {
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

          const endTimer = setTimeout(() => {
            setFlyingCards((prev) => prev.filter((c) => c.id !== flyId));
            setSeatCards((prev) => {
              const key = delivery.seatIndex;
              const existing = prev[key] || [];
              if (existing.length >= cardsPerPlayer) return prev;
              return { ...prev, [key]: [...existing, delivery.card] };
            });
          }, DEAL_FLY_MS);
          dealTimers.current.push(endTimer);
        }, delivery.delayMs);

        dealTimers.current.push(startTimer);
      });
    },
    [socketId, cardsPerPlayer, clearDealTimers],
  );

  useEffect(() => {
    // Only listen to one deal event to avoid double-dealing / overlapping stacks.
    const onCardsDealt = (payload) => playDeliveries(payload.deliveries);
    socket.on('game:cardsDealt', onCardsDealt);
    return () => {
      socket.off('game:cardsDealt', onCardsDealt);
      clearDealTimers();
    };
  }, [playDeliveries, clearDealTimers]);

  useEffect(() => {
    if (roundPhase === 'waiting' && !room.myHand) {
      clearDealTimers();
      setSeatCards({});
      setFlyingCards([]);
      setDeckOffset({ x: 0, y: 0 });
    }
  }, [roundPhase, room.myHand, clearDealTimers]);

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
      x: Math.max(-40, Math.min(40, dragStart.current.ox + dx)),
      y: Math.max(-28, Math.min(28, dragStart.current.oy + dy)),
    });
  };

  const onDeckPointerUp = (e) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const getSeatCards = (seatIndex, playerId) => {
    const animated = seatCards[seatIndex];
    if (animated?.length) return limitCards(animated, cardsPerPlayer);

    const handInfo = room.playerHands?.find((h) => h.seatIndex === seatIndex);
    if (handInfo?.cards?.length) return limitCards(handInfo.cards, cardsPerPlayer);

    if (playerId === socketId && room.myHand?.cards?.length) {
      return limitCards(room.myHand.cards, cardsPerPlayer);
    }

    const count = Math.min(handInfo?.cardCount || 0, cardsPerPlayer || 0);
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
                '--card-index': fly.cardIndex,
              }}
            >
              {fly.isMine ? <CardFace card={fly.card} className="fly-card" /> : <CardBack className="fly-card" />}
            </div>
          );
        })}

        {seatSlots.map((slot) => {
          const visual = visualSeatIndex(slot.seatIndex, mySeatIndex);
          const pos = VISUAL_SEAT_STYLES[visual];
          const cards = getSeatCards(slot.seatIndex, slot.playerId);
          const faceUp = showFace(slot.playerId, cards);
          const isWinner =
            revealed && room.lastShowdown?.winnerIds?.includes(slot.playerId);
          const playerRecord = room.players?.find((p) => p.id === slot.playerId);
          const isBotSeat = Boolean(playerRecord?.isBot);
          const handLabel =
            (slot.playerId === socketId && room.myHand?.label) ||
            room.playerHands?.find((h) => h.seatIndex === slot.seatIndex)?.label ||
            null;

          return (
            <div
              key={slot.seatIndex}
              className={`table-seat seat-${visual} ${slot.occupied ? 'occupied' : 'empty'} ${slot.playerId === socketId ? 'self' : ''} ${isWinner ? 'winner' : ''} ${isBotSeat ? 'bot-seat' : ''}`}
              style={{ left: pos.left, top: pos.top }}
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
                <div className="seat-hand" data-count={cards.length}>
                  {cards.map((card, i) =>
                    faceUp && card !== 'back' ? (
                      <CardFace key={`${slot.seatIndex}-${i}-${card}`} card={card} className="seat-card" />
                    ) : (
                      <CardBack key={`${slot.seatIndex}-${i}-back`} className="seat-card" />
                    ),
                  )}
                </div>
              )}
              {handLabel && (faceUp || slot.playerId === socketId) && (
                <div className="seat-hand-label">{handLabel}</div>
              )}
              {slot.occupied && (
                <div className="seat-balance">
                  ${Number(playerRecord?.balance || 0).toFixed(2)}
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
