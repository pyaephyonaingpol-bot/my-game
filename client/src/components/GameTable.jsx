import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../socket';
import { CardBack, CardFace } from './Card';
import './GameTable.css';

const TABLE_SEAT_COUNT = 5;
const DEAL_FLY_MS = 360;

/* Even 5-seat oval: self at bottom, then CCW around the felt. */
const VISUAL_SEAT_STYLES = [
  { left: '50%', top: '86%' },
  { left: '9%', top: '52%' },
  { left: '24%', top: '16%' },
  { left: '76%', top: '16%' },
  { left: '91%', top: '52%' },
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
  return cards.slice(0, max > 0 ? max : 5);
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
  const maxCards =
    room.rules?.maxCardsPerPlayer || room.maxCards || (allowsHit ? 3 : room.rules?.cardsPerPlayer || 5);
  const myPlayer = room.players?.find((p) => p.id === socketId);
  const mySeatIndex = myPlayer?.seatIndex;
  const revealed = Boolean(room.revealed);
  const canHit = Boolean(room.canHit);
  const canStay = Boolean(room.canStay);
  const inPlay = roundPhase === 'drawing' || roundPhase === 'ready' || roundPhase === 'dealt';

  const clearDealTimers = useCallback(() => {
    dealTimers.current.forEach((id) => clearTimeout(id));
    dealTimers.current = [];
  }, []);

  const playDeliveriesClean = useCallback(
    (deliveries, { append = false } = {}) => {
      if (!deliveries?.length) return;

      if (!append) {
        clearDealTimers();
        setSeatCards({});
        setFlyingCards([]);
      }

      const seq = (dealSeq.current += 1);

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
              const next = [...(prev[key] || [])];
              if (next.length > delivery.cardIndex) {
                next[delivery.cardIndex] = delivery.card;
              } else {
                while (next.length < delivery.cardIndex) next.push('back');
                next.push(delivery.card);
              }
              return { ...prev, [key]: next.slice(0, maxCards) };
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
      playDeliveriesClean(payload.deliveries, { append: Boolean(payload.append) });
    socket.on('game:cardsDealt', onCardsDealt);
    return () => {
      socket.off('game:cardsDealt', onCardsDealt);
      clearDealTimers();
    };
  }, [playDeliveriesClean, clearDealTimers]);

  useEffect(() => {
    if (roundPhase === 'waiting') {
      clearDealTimers();
      setSeatCards({});
      setFlyingCards([]);
      setDeckOffset({ x: 0, y: 0 });
    }
  }, [roundPhase, clearDealTimers]);

  useEffect(() => {
    if (mySeatIndex == null || !room.myHand?.cards?.length || !inPlay) return;
    setSeatCards((prev) => ({
      ...prev,
      [mySeatIndex]: room.myHand.cards.slice(0, maxCards),
    }));
  }, [mySeatIndex, room.myHand?.cards, inPlay, maxCards]);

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
    setDeckOffset({
      x: Math.max(-40, Math.min(40, dragStart.current.ox + (e.clientX - dragStart.current.x))),
      y: Math.max(-28, Math.min(28, dragStart.current.oy + (e.clientY - dragStart.current.y))),
    });
  };

  const onDeckPointerUp = (e) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const getSeatCards = (seatIndex, playerId) => {
    if (!inPlay) return [];

    const animated = seatCards[seatIndex];
    if (animated?.length) return limitCards(animated, maxCards);

    const handInfo = room.playerHands?.find((h) => h.seatIndex === seatIndex);
    if (handInfo?.cards?.length) return limitCards(handInfo.cards, maxCards);

    if (playerId === socketId && room.myHand?.cards?.length) {
      return limitCards(room.myHand.cards, maxCards);
    }

    const count = Math.min(handInfo?.cardCount || 0, maxCards);
    if (count > 0) return Array(count).fill('back');
    return [];
  };

  const showFace = (playerId, cards) => {
    if (!cards.length || cards[0] === 'back') return false;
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

  const showdownHands = room.lastShowdown?.hands || [];
  const showdownActive = Boolean(!inPlay && showdownHands.length > 0);
  const versusBank = Boolean(room.versusBank || room.rules?.versusBank);
  const iAmBank = Boolean(versusBank && (room.bankerId === socketId || room.dealerId === socketId));
  const bankerName = room.bankerName || room.players?.find((p) => p.id === room.bankerId || p.id === room.dealerId)?.name;
  const bankRoundsLimit = room.bankRoundsLimit || room.dealerRotationLimit || 5;
  const bankRound =
    room.bankRound ||
    Math.min((room.dealerRotationCount || 0) + 1, bankRoundsLimit);
  const bankRoundsRemaining =
    room.bankRoundsRemaining ?? Math.max(0, bankRoundsLimit - (room.dealerRotationCount || 0));
  const bankRoundLabel = room.bankRoundLabel || `Round ${bankRound}/${bankRoundsLimit}`;

  return (
    <div className={`game-table-wrap ${showdownActive ? 'showdown-active' : ''}`}>
      <div className={`game-table ${showdownActive ? 'revealing' : ''}`} ref={tableRef}>
        <div className="table-surface" />

        <div className="table-top-status">
          {versusBank && bankerName && !showdownActive && (
            <div className="table-bank-banner">
              <span>
                Bank: <strong>{bankerName}</strong>
                {iAmBank ? ' (you)' : ''}
              </span>
              <span
                className="bank-round-chip"
                title={`${bankRoundsRemaining} round(s) left before Bank changes`}
              >
                {bankRoundLabel}
                <span className="bank-round-left"> · {bankRoundsRemaining} left</span>
              </span>
            </div>
          )}

          {showdownActive && (
            <div className="table-showdown-summary">
              {versusBank || room.lastShowdown?.versusBank ? (
                <>
                  <span className="summary-title">Showdown</span>
                  <span className="summary-detail">
                    Bank {room.lastShowdown?.bankerName || bankerName}
                    {room.lastShowdown?.bankLabel ? ` · ${room.lastShowdown.bankLabel}` : ''}
                  </span>
                  {room.lastShowdown?.dealerRotated ? (
                    <span className="summary-detail">
                      Bank → {room.lastShowdown?.nextBankerName || 'next'}
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span className="summary-title">Showdown</span>
                  <span className="summary-detail">
                    Winner:{' '}
                    {room.lastShowdown?.winnerName || showdownHands.find((h) => h.won)?.playerName}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {!showdownActive && (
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
            {roundPhase === 'waiting' && <span className="deck-label">Deal 2 cards</span>}
          </div>
        )}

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
          const playerRecord = room.players?.find((p) => p.id === slot.playerId);
          const isBotSeat = Boolean(playerRecord?.isBot);
          const handInfo = room.playerHands?.find((h) => h.seatIndex === slot.seatIndex);
          const isBankSeat = Boolean(
            playerRecord?.isBank ||
              playerRecord?.isDealer ||
              slot.playerId === room.bankerId ||
              slot.playerId === room.dealerId ||
              (showdownActive && showdownHands.find((h) => h.playerId === slot.playerId)?.isBank),
          );
          const showdownHand = showdownHands.find((h) => h.playerId === slot.playerId);
          const atShowdown = showdownActive && Boolean(showdownHand);
          const displayCards = atShowdown
            ? limitCards(showdownHand.cards, maxCards)
            : cards;
          const displayFaceUp = atShowdown ? true : faceUp;
          const handLabel = atShowdown
            ? showdownHand.label
            : slot.playerId === socketId && room.myHand?.label
              ? room.myHand.label
              : null;
          const handPoints = atShowdown
            ? showdownHand.points
            : slot.playerId === socketId && room.myHand
              ? room.myHand.points
              : null;
          const decision = handInfo?.decision || playerRecord?.decision;
          const vsResult = showdownHand?.vsBank;
          const isWinner = atShowdown && (showdownHand?.won || vsResult === 'win');
          const isLoser = atShowdown && vsResult === 'lose';
          const betVsBank = Number(
            playerRecord?.betAgainstBank || handInfo?.betAgainstBank || 0,
          );
          const payoutText =
            atShowdown && !isBankSeat && typeof showdownHand?.betAgainstBank === 'number'
              ? vsResult === 'win'
                ? showdownHand.resultLabel?.replace(/^Beat Bank ·\s*/, '') || null
                : vsResult === 'lose'
                  ? showdownHand.resultLabel?.replace(/^Lost to Bank ·\s*/, '') || null
                  : null
              : null;

          return (
            <div
              key={slot.seatIndex}
              className={[
                'table-seat',
                `seat-${visual}`,
                slot.occupied ? 'occupied' : 'empty',
                slot.playerId === socketId ? 'self' : '',
                isWinner ? 'winner' : '',
                isLoser ? 'lost-to-bank' : '',
                isBotSeat ? 'bot-seat' : '',
                isBankSeat ? 'bank-seat' : '',
                atShowdown ? 'showdown-seat' : '',
                vsResult === 'win' ? 'won-vs-bank' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ left: pos.left, top: pos.top }}
            >
              {displayCards.length > 0 && (
                <div
                  className={`seat-hand ${atShowdown ? 'revealed' : ''}`}
                  data-count={displayCards.length}
                >
                  {displayCards.map((card, i) =>
                    displayFaceUp && card !== 'back' ? (
                      <CardFace
                        key={`${slot.seatIndex}-${i}-${card}`}
                        card={card}
                        className={`seat-card ${atShowdown ? 'reveal-card' : ''}`}
                        style={atShowdown ? { animationDelay: `${i * 60}ms` } : undefined}
                      />
                    ) : (
                      <CardBack key={`${slot.seatIndex}-${i}-back`} className="seat-card" />
                    ),
                  )}
                </div>
              )}

              <div className="seat-info">
                <div className="seat-avatar">
                  {slot.occupied ? slot.playerName?.slice(0, 2).toUpperCase() : '—'}
                </div>

                {atShowdown && isWinner && <div className="seat-outcome-badge win">WIN</div>}
                {atShowdown && isLoser && <div className="seat-outcome-badge lose">LOSE</div>}
                {atShowdown && isBankSeat && !isWinner && (
                  <div className="seat-outcome-badge bank">BANK</div>
                )}
                {!atShowdown && isBankSeat && slot.occupied && (
                  <div className="bank-badge" title={bankRoundLabel}>
                    BANK
                    <span className="bank-badge-round">
                      {bankRound}/{bankRoundsLimit}
                    </span>
                  </div>
                )}

                <div className="seat-name">
                  {slot.occupied ? (
                    <>
                      {slot.playerName}
                      {isBotSeat && ' · AI'}
                      {slot.playerId === socketId && ' (you)'}
                    </>
                  ) : (
                    'Open seat'
                  )}
                </div>

                {inPlay && !isBankSeat && betVsBank > 0 && (
                  <div className="seat-bet">vs Bank ${betVsBank.toFixed(2)}</div>
                )}

                {atShowdown && (handPoints != null || handLabel) && (
                  <div className="seat-showdown-meta">
                    {handPoints != null && (
                      <span className="seat-score">{handPoints} pts</span>
                    )}
                    {handLabel && <span className="seat-hand-label">{handLabel}</span>}
                  </div>
                )}

                {!atShowdown && handLabel && <div className="seat-hand-label">{handLabel}</div>}

                {atShowdown && payoutText && (
                  <div className={`seat-vs-result ${isWinner ? 'win' : 'lose'}`}>{payoutText}</div>
                )}

                {!atShowdown && slot.playerId === socketId && room.myHand && inPlay && (
                  <div className="seat-score">{room.myHand.points} pts</div>
                )}

                {decision && decision !== 'pending' && inPlay && (
                  <div className="seat-decision">
                    {decision === 'hit' ? 'Hit' : decision === 'autoshan' ? 'AutoShan' : 'Stay'}
                  </div>
                )}

                {slot.occupied && !atShowdown && (
                  <div className="seat-balance">
                    ${Number(playerRecord?.balance || 0).toFixed(2)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="table-controls">
        {roundPhase === 'waiting' && (
          <button type="button" className="primary" disabled={!isDealer} onClick={onStartRound}>
            Deal 2 cards
          </button>
        )}

        {allowsHit && roundPhase === 'drawing' && (
          <div className="action-row">
            <button type="button" className="primary" disabled={!canHit} onClick={onHit}>
              Draw 3rd Card (Hit)
            </button>
            <button type="button" className="ghost" disabled={!canStay} onClick={onStay}>
              Stand (Stay)
            </button>
            {room.myHand?.autoShan && (
              <span className="hand-label-inline">AutoShan {room.myHand.points} — standing</span>
            )}
            {room.myHand && !room.myHand.autoShan && (canHit || canStay) && (
              <span className="hand-label-inline">Your score: {room.myHand.points}</span>
            )}
            {!canHit && !canStay && room.myDecision && room.myDecision !== 'pending' && (
              <span className="muted-inline">You chose: {room.myDecision}</span>
            )}
          </div>
        )}

        {(roundPhase === 'drawing' || roundPhase === 'ready' || roundPhase === 'dealt') && (
          <>
            <button
              type="button"
              className="ghost"
              disabled={iAmBank}
              onClick={() => onBet(10)}
              title={iAmBank ? 'Bank does not bet against itself' : 'Bet against the Bank'}
            >
              {versusBank ? 'Bet $10 vs Bank' : 'Bet $10'}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={iAmBank}
              onClick={() => onBet(50)}
              title={iAmBank ? 'Bank does not bet against itself' : 'Bet against the Bank'}
            >
              {versusBank ? 'Bet $50 vs Bank' : 'Bet $50'}
            </button>
            {iAmBank && (
              <span className="muted-inline">You are the Bank — others bet against you</span>
            )}
          </>
        )}

        {(roundPhase === 'ready' || (roundPhase === 'dealt' && !allowsHit)) && (
          <button type="button" className="primary" disabled={!isDealer} onClick={onShowdown}>
            {versusBank ? 'Settle vs Bank' : 'Showdown'}
          </button>
        )}

        {allowsHit && roundPhase === 'drawing' && room.pendingDecisions > 0 && (
          <span className="muted-inline">Waiting on {room.pendingDecisions} player(s)…</span>
        )}

        {room.myHand?.label && inPlay && (
          <span className="hand-label-inline">
            {room.myHand.label}
            {room.myHand.multiplier > 1 ? ` · ×${room.myHand.multiplier}` : ''}
          </span>
        )}
      </div>
    </div>
  );
}
