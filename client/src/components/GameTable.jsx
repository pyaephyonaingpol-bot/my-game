import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../socket';
import { CardBack, CardFace } from './Card';
import './GameTable.css';

const TABLE_SEAT_COUNT = 5;
const DEAL_FLY_MS = 380;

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
  const cap = max > 0 ? max : 5;
  return cards.slice(0, cap);
}

export function GameTable({
  room,
  socketId,
  isDealer,
  onStartRound,
  onBet,
  onShowdown,
  onHit,
  onStay,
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
  const allowsHit = Boolean(room.rules?.allowsHit || room.allowsHit);
  const maxCards = room.rules?.maxCardsPerPlayer || room.maxCards || (allowsHit ? 3 : room.rules?.cardsPerPlayer || 5);
  const initialCards = room.rules?.cardsPerPlayer || room.initialCards || (allowsHit ? 2 : maxCards);
  const myPlayer = room.players?.find((p) => p.id === socketId);
  const mySeatIndex = myPlayer?.seatIndex;
  const revealed = Boolean(room.revealed) || Boolean(room.lastShowdown?.winnerIds?.length);
  const canHit = Boolean(room.canHit);
  const canStay = Boolean(room.canStay);

  const clearDealTimers = useCallback(() => {
    dealTimers.current.forEach((id) => clearTimeout(id));
    dealTimers.current = [];
  }, []);

  const playDeliveries = useCallback(
    (deliveries, { append = false } = {}) => {
      if (!deliveries?.length) return;

      if (!append) {
        clearDealTimers();
        setSeatCards({});
        setFlyingCards([]);
      }

      const seq = (dealSeq.current += 1);

      deliveries.forEach((delivery) => {
        const flyId = `${seq}-${delivery.playerId}-${delivery.cardIndex}-${delivery.delayMs}`;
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
              if (existing.length >= maxCards) return prev;
              // Avoid duplicating the same card index slot
              if (existing[delivery.cardIndex]) {
                const next = [...existing];
                next[delivery.cardIndex] = delivery.card;
                return { ...prev, [key]: next };
              }
              return { ...prev, [key]: [...existing, delivery.card] };
            });
          }, DEAL_FLY_MS);
          dealTimers.current.push(endTimer);
        }, delivery.delayMs || 0);

        dealTimers.current.push(startTimer);
      });
    },
    [socketId, maxCards, clearDealTimers],
  );

  useEffect(() => {
    const onCardsDealt = (payload) =>
      playDeliveries(payload.deliveries, { append: Boolean(payload.append) });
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

  // Keep seat cards in sync with private hand after hit
  useEffect(() => {
    if (mySeatIndex == null || !room.myHand?.cards?.length) return;
    setSeatCards((prev) => ({
      ...prev,
      [mySeatIndex]: room.myHand.cards,
    }));
  }, [mySeatIndex, room.myHand?.cards]);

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
    if (animated?.length) return limitCards(animated, maxCards);

    const handInfo = room.playerHands?.find((h) => h.seatIndex === seatIndex);
    if (handInfo?.cards?.length) return limitCards(handInfo.cards, maxCards);

    if (playerId === socketId && room.myHand?.cards?.length) {
      return limitCards(room.myHand.cards, maxCards);
    }

    const count = Math.min(handInfo?.cardCount || 0, maxCards);
    if (count > 0 && roundPhase !== 'waiting') {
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

  const dealLabel = allowsHit
    ? `Deal ${initialCards} cards`
    : `Deal ${initialCards} cards to seats`;

  const phaseHint =
    roundPhase === 'drawing'
      ? 'Hit or Stay'
      : roundPhase === 'ready'
        ? 'Ready for showdown'
        : roundPhase === 'dealt'
          ? 'Round in progress'
          : 'Waiting for next round';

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
            {roundPhase === 'waiting' ? 'Drag deck · Deal' : phaseHint}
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
              {fly.isMine ? (
                <CardFace card={fly.card} className="fly-card" />
              ) : (
                <CardBack className="fly-card" />
              )}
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
          const handInfo = room.playerHands?.find((h) => h.seatIndex === slot.seatIndex);
          const handLabel =
            (slot.playerId === socketId && room.myHand?.label) ||
            (revealed ? handInfo?.label : null);
          const decision = handInfo?.decision || playerRecord?.decision;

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
                      <CardFace
                        key={`${slot.seatIndex}-${i}-${card}`}
                        card={card}
                        className="seat-card"
                      />
                    ) : (
                      <CardBack key={`${slot.seatIndex}-${i}-back`} className="seat-card" />
                    ),
                  )}
                </div>
              )}
              {handLabel && (faceUp || slot.playerId === socketId) && (
                <div className="seat-hand-label">{handLabel}</div>
              )}
              {decision && decision !== 'pending' && roundPhase !== 'waiting' && !revealed && (
                <div className="seat-decision">
                  {decision === 'hit' ? 'Hit' : decision === 'autoshan' ? 'AutoShan' : 'Stay'}
                </div>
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
            {dealLabel}
          </button>
        )}

        {allowsHit && roundPhase === 'drawing' && (
          <>
            <button type="button" className="primary" disabled={!canHit} onClick={onHit}>
              Draw Card
            </button>
            <button type="button" className="ghost" disabled={!canStay} onClick={onStay}>
              Stay
            </button>
            {room.myHand?.autoShan && (
              <span className="hand-label-inline">AutoShan (8/9) — standing</span>
            )}
            {!canHit && !canStay && !room.myHand?.autoShan && room.myDecision && (
              <span className="muted-inline">You chose: {room.myDecision}</span>
            )}
          </>
        )}

        {(roundPhase === 'dealt' || roundPhase === 'drawing' || roundPhase === 'ready') && (
          <>
            <button type="button" className="ghost" onClick={() => onBet(10)}>
              Bet $10
            </button>
            <button type="button" className="ghost" onClick={() => onBet(50)}>
              Bet $50
            </button>
          </>
        )}

        {(roundPhase === 'ready' || (roundPhase === 'dealt' && !allowsHit)) && (
          <button type="button" className="primary" disabled={!isDealer} onClick={onShowdown}>
            Showdown
          </button>
        )}

        {allowsHit && roundPhase === 'drawing' && room.pendingDecisions > 0 && (
          <span className="muted-inline">Waiting on {room.pendingDecisions} player(s)…</span>
        )}

        {room.myHand?.label && roundPhase !== 'waiting' && (
          <span className="hand-label-inline">
            Your hand: {room.myHand.label}
            {room.myHand.multiplier > 1 ? ` · ×${room.myHand.multiplier}` : ''}
          </span>
        )}
      </div>
    </div>
  );
}
