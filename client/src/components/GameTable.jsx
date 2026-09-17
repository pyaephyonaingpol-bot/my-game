import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { socket } from '../socket';
import { fx, unlockAudio } from '../fx';
import { CardBack, CardFace } from './Card';
import { SqueezeModal } from './SqueezeModal';
import { isAutoRevealed, isHandFullyPeeked, peekKey } from './peekUtils';
import './GameTable.css';

const TABLE_SEAT_COUNT = 5;
const DEAL_FLY_MS = 360;
const CHIP_FLY_MS = 650;

/* Even 5-seat oval (angular step ~72° around the felt). */
const VISUAL_SEAT_STYLES = [
  { left: '50%', top: '90%' },
  { left: '10%', top: '62%' },
  { left: '25%', top: '17%' },
  { left: '75%', top: '17%' },
  { left: '90%', top: '62%' },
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
  onForfeit,
}) {
  const [flyingCards, setFlyingCards] = useState([]);
  const [flyingChips, setFlyingChips] = useState([]);
  const [seatCards, setSeatCards] = useState({});
  const [deckOffset, setDeckOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [peekedCards, setPeekedCards] = useState({});
  const [squeezeOpen, setSqueezeOpen] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const dealTimers = useRef([]);
  const chipTimers = useRef([]);
  const tableRef = useRef(null);
  const dealSeq = useRef(0);
  const autoSqueezeFor = useRef('');
  const chipSeq = useRef(0);

  const roundPhase = room.roundPhase || 'waiting';
  const allowsHit = Boolean(room.rules?.allowsHit || room.allowsHit);
  const peekEnabled = Boolean(room.versusBank || room.rules?.versusBank || allowsHit);
  const maxCards =
    room.rules?.maxCardsPerPlayer || room.maxCards || (allowsHit ? 3 : room.rules?.cardsPerPlayer || 5);
  const myPlayer = room.players?.find((p) => p.id === socketId);
  const mySeatIndex = myPlayer?.seatIndex;
  const revealed = Boolean(room.revealed);
  const canHit = Boolean(room.canHit);
  const canStay = Boolean(room.canStay);
  const inPlay = roundPhase === 'drawing' || roundPhase === 'ready' || roundPhase === 'dealt';
  const myHandCards = Array.isArray(room.myHand?.cards) ? room.myHand.cards : [];
  const myCardsPeeked = isHandFullyPeeked(mySeatIndex, myHandCards, peekedCards);

  const markCardPeeked = useCallback(
    (seatIndex, cardIndex, card) => {
      const key = peekKey(seatIndex, cardIndex, card);
      setPeekedCards((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    },
    [],
  );

  // Both dealt cards start facedown; peek commits only from the squeeze stack.
  useEffect(() => {
    if (!peekEnabled || mySeatIndex == null || !myHandCards.length) return;
    setPeekedCards((prev) => {
      let next = null;
      myHandCards.forEach((card, i) => {
        if (!isAutoRevealed(i, myHandCards.length)) return;
        const key = peekKey(mySeatIndex, i, card);
        if (!prev[key]) {
          if (!next) next = { ...prev };
          next[key] = true;
        }
      });
      return next || prev;
    });
  }, [peekEnabled, mySeatIndex, myHandCards]);

  const openSqueeze = useCallback(() => {
    if (!peekEnabled || myCardsPeeked || !myHandCards.length) return;
    setSqueezeOpen(true);
  }, [peekEnabled, myCardsPeeked, myHandCards.length]);

  const clearDealTimers = useCallback(() => {
    dealTimers.current.forEach((id) => clearTimeout(id));
    dealTimers.current = [];
  }, []);

  const clearChipTimers = useCallback(() => {
    chipTimers.current.forEach((id) => clearTimeout(id));
    chipTimers.current = [];
  }, []);

  const spawnChipFlight = useCallback(
    (amount, fromSeatIndex, { reverse = false, burst = 1 } = {}) => {
      unlockAudio();
      if (!reverse) fx.bet();
      const style = seatStyleFor(fromSeatIndex ?? mySeatIndex, mySeatIndex);
      const count = Math.max(1, Math.min(3, burst || (amount >= 50 ? 3 : 1)));
      for (let i = 0; i < count; i += 1) {
        const id = `chip-${(chipSeq.current += 1)}-${amount}-${i}`;
        const delay = i * 70;
        const timerStart = setTimeout(() => {
          setFlyingChips((prev) => [
            ...prev,
            {
              id,
              amount,
              left: style.left,
              top: style.top,
              reverse,
              wobble: (i - 1) * 10,
            },
          ]);
          const timerEnd = setTimeout(() => {
            setFlyingChips((prev) => prev.filter((c) => c.id !== id));
          }, CHIP_FLY_MS);
          chipTimers.current.push(timerEnd);
        }, delay);
        chipTimers.current.push(timerStart);
      }
    },
    [mySeatIndex],
  );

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
          fx.deal();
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
    const onBetPlaced = (payload = {}) => {
      // Local player already spawned an optimistic chip on button press.
      if (payload.playerId === socketId) return;
      const seat =
        payload.seatIndex ??
        room.players?.find((p) => p.id === payload.playerId)?.seatIndex ??
        mySeatIndex;
      spawnChipFlight(payload.amount || 10, seat, {
        burst: Number(payload.amount) >= 50 ? 3 : 1,
      });
    };
    const onRoundResult = (payload = {}) => {
      const comparisons = payload.comparisons || payload.room?.lastShowdown?.comparisons || [];
      comparisons.forEach((c, idx) => {
        if (c.winner !== 'player') return;
        const seat =
          room.players?.find((p) => p.id === c.playerId)?.seatIndex ?? mySeatIndex;
        const timer = setTimeout(() => {
          spawnChipFlight(Math.max(10, Math.round((c.payoutCents || 1000) / 100)), seat, {
            reverse: true,
            burst: 2,
          });
        }, idx * 90);
        chipTimers.current.push(timer);
      });
    };
    socket.on('game:cardsDealt', onCardsDealt);
    socket.on('game:betPlaced', onBetPlaced);
    socket.on('game:roundResult', onRoundResult);
    return () => {
      socket.off('game:cardsDealt', onCardsDealt);
      socket.off('game:betPlaced', onBetPlaced);
      socket.off('game:roundResult', onRoundResult);
      clearDealTimers();
      clearChipTimers();
    };
  }, [playDeliveriesClean, clearDealTimers, clearChipTimers, spawnChipFlight, mySeatIndex, room.players, socketId]);

  useEffect(() => {
    if (roundPhase === 'waiting') {
      clearDealTimers();
      setSeatCards({});
      setFlyingCards([]);
      setDeckOffset({ x: 0, y: 0 });
      setPeekedCards({});
      setSqueezeOpen(false);
      autoSqueezeFor.current = '';
    }
  }, [roundPhase, clearDealTimers]);

  // Auto-open squeeze view when a new hand is dealt (after deal animation lands).
  useEffect(() => {
    if (!peekEnabled || !inPlay || myCardsPeeked || !myHandCards.length) return;
    if (mySeatIndex == null) return;
    if (flyingCards.some((f) => f.isMine)) return;

    const signature = `${mySeatIndex}:${myHandCards.join(',')}`;
    if (autoSqueezeFor.current === signature) return;

    autoSqueezeFor.current = signature;
    const timer = window.setTimeout(() => setSqueezeOpen(true), 100);
    return () => window.clearTimeout(timer);
  }, [
    peekEnabled,
    inPlay,
    myCardsPeeked,
    myHandCards,
    mySeatIndex,
    flyingCards,
  ]);

  useEffect(() => {
    if (mySeatIndex == null || !room.myHand?.cards?.length || !inPlay) return;
    const hand = room.myHand.cards.slice(0, maxCards);
    if (peekEnabled && !myCardsPeeked) {
      setSeatCards((prev) => ({
        ...prev,
        [mySeatIndex]: hand.map((card, i) =>
          isAutoRevealed(i, hand.length) || peekedCards[peekKey(mySeatIndex, i, card)]
            ? card
            : 'back',
        ),
      }));
      return;
    }
    setSeatCards((prev) => ({
      ...prev,
      [mySeatIndex]: hand,
    }));
  }, [mySeatIndex, room.myHand?.cards, inPlay, maxCards, peekEnabled, myCardsPeeked, peekedCards]);

  const onDeckPointerDown = (e) => {
    if (roundPhase !== 'waiting' || squeezeOpen) return;
    setIsDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      ox: deckOffset.x,
      oy: deckOffset.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onDeckPointerMove = (e) => {
    if (!isDragging) return;
    setDeckOffset({
      x: Math.max(-40, Math.min(40, dragStart.current.ox + (e.clientX - dragStart.current.x))),
      y: Math.max(-28, Math.min(28, dragStart.current.oy + (e.clientY - dragStart.current.y))),
    });
  };

  const onDeckPointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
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

        {roundPhase === 'waiting' && !showdownActive && (
          <div
            className={`table-deck ready ${isDragging ? 'dragging' : ''}`}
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
          </div>
        )}

        {flyingCards.map((fly) => {
          const style = seatStyleFor(fly.seatIndex, mySeatIndex);
          const showFlyFace = fly.isMine && !peekEnabled;
          return (
            <div
              key={fly.id}
              className={`flying-card ${showFlyFace ? 'face-up' : 'face-down'}`}
              style={{
                '--to-left': style.left,
                '--to-top': style.top,
                '--card-index': fly.cardIndex,
              }}
            >
              {showFlyFace ? (
                <CardFace card={fly.card} className="fly-card" />
              ) : (
                <CardBack className="fly-card" />
              )}
            </div>
          );
        })}

        <div className="table-pot-anchor" aria-hidden="true">
          <div className="table-pot-pile">
            <span className="pot-chip pot-chip-a">$</span>
            <span className="pot-chip pot-chip-b">$</span>
            <span className="pot-chip pot-chip-c">$</span>
          </div>
        </div>

        {flyingChips.map((chip) => (
          <div
            key={chip.id}
            className={`flying-chip chip-${chip.amount} ${chip.reverse ? 'is-payout' : ''}`}
            style={{
              '--from-left': chip.left,
              '--from-top': chip.top,
              '--wobble': `${chip.wobble || 0}px`,
            }}
          >
            ${chip.amount}
          </div>
        ))}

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
          const isMySeat = slot.playerId === socketId;
          const usePeek =
            peekEnabled && isMySeat && inPlay && !atShowdown && myHandCards.length > 0;
          const canOpenSqueeze = usePeek && !myCardsPeeked;

          return (
            <div
              key={slot.seatIndex}
              className={[
                'table-seat',
                `seat-${visual}`,
                slot.occupied ? 'occupied' : 'empty',
                isMySeat ? 'self' : '',
                isWinner ? 'winner' : '',
                isLoser ? 'lost-to-bank' : '',
                isBotSeat ? 'bot-seat' : '',
                isBankSeat ? 'bank-seat' : '',
                atShowdown ? 'showdown-seat' : '',
                vsResult === 'win' ? 'won-vs-bank' : '',
                handInfo?.natural || (isMySeat && room.myHand?.natural && myCardsPeeked)
                  ? 'natural-seat'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ left: pos.left, top: pos.top }}
            >
              {displayCards.length > 0 && (
                <div
                  className={`seat-hand ${atShowdown ? 'revealed' : ''} ${usePeek && !myCardsPeeked ? 'awaiting-peek' : ''}`}
                  data-count={displayCards.length}
                  onClick={(e) => {
                    if (!canOpenSqueeze) return;
                    e.stopPropagation();
                    openSqueeze();
                  }}
                  role={canOpenSqueeze ? 'button' : undefined}
                  tabIndex={canOpenSqueeze ? 0 : undefined}
                  aria-label={canOpenSqueeze ? 'Tap to peek your cards' : undefined}
                  onKeyDown={
                    canOpenSqueeze
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openSqueeze();
                          }
                        }
                      : undefined
                  }
                >
                  {displayCards.map((card, i) => {
                    const actualCard =
                      isMySeat && myHandCards[i] && myHandCards[i] !== 'back'
                        ? myHandCards[i]
                        : card;
                    const peekKeyVal = peekKey(slot.seatIndex, i, actualCard);
                    const autoFace = usePeek && isAutoRevealed(i, myHandCards.length);
                    const showFace =
                      atShowdown ||
                      autoFace ||
                      (displayFaceUp &&
                        actualCard !== 'back' &&
                        (!usePeek || Boolean(peekedCards[peekKeyVal])));

                    if (showFace && actualCard !== 'back') {
                      return (
                        <CardFace
                          key={`${slot.seatIndex}-${i}-${actualCard}`}
                          card={actualCard}
                          size="seat"
                          className={`seat-card ${atShowdown ? 'reveal-card' : ''}`}
                          style={atShowdown ? { animationDelay: `${i * 60}ms` } : undefined}
                        />
                      );
                    }
                    return (
                      <CardBack
                        key={`${slot.seatIndex}-${i}-back`}
                        size="seat"
                        className="seat-card"
                        onClick={
                          canOpenSqueeze
                            ? (e) => {
                                e.stopPropagation();
                                openSqueeze();
                              }
                            : undefined
                        }
                      />
                    );
                  })}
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
                      {isMySeat && ' (you)'}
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
                    {showdownHand?.tiebreakDetail && (
                      <span className="seat-tiebreak">{showdownHand.tiebreakDetail}</span>
                    )}
                  </div>
                )}

                {!atShowdown &&
                  handLabel &&
                  (!isMySeat || myCardsPeeked || !peekEnabled) &&
                  !(isMySeat && room.myHand) && (
                    <div className="seat-hand-label">{handLabel}</div>
                  )}

                {atShowdown && payoutText && (
                  <div className={`seat-vs-result ${isWinner ? 'win' : 'lose'}`}>{payoutText}</div>
                )}

                {!atShowdown &&
                  isMySeat &&
                  room.myHand &&
                  inPlay &&
                  (!peekEnabled || myCardsPeeked) && (
                    <div className="seat-score">
                      {`${room.myHand.points} pts`}
                    </div>
                  )}

                {decision && decision !== 'pending' && inPlay && (!isMySeat || myCardsPeeked) && (
                  <div className="seat-decision">
                    {decision === 'hit'
                      ? 'Hit'
                      : decision === 'forfeit'
                        ? 'Cleared'
                        : 'Stay'}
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
            <button
              type="button"
              className="primary"
              disabled={!canHit || (peekEnabled && !myCardsPeeked)}
              onClick={onHit}
              title={peekEnabled && !myCardsPeeked ? 'Squeeze your cards first' : undefined}
            >
              Draw 3rd Card (Hit)
            </button>
            <button
              type="button"
              className="ghost"
              disabled={!canStay || (peekEnabled && !myCardsPeeked)}
              onClick={onStay}
              title={peekEnabled && !myCardsPeeked ? 'Squeeze your cards first' : undefined}
            >
              Stand (Stay)
            </button>
            <button
              type="button"
              className="ghost danger"
              disabled={(!canStay && !room.canForfeit) || (peekEnabled && !myCardsPeeked)}
              onClick={onForfeit}
              title={peekEnabled && !myCardsPeeked ? 'Squeeze your cards first' : 'Clear / give up this hand'}
            >
              Clear Cards
            </button>
            {room.myHand && (canHit || canStay || room.canForfeit) && myCardsPeeked && (
              <span className="hand-label-inline">
                Score {room.myHand.points} — choose Hit, Stay, or Clear
              </span>
            )}
            {!canHit && !canStay && room.myDecision && room.myDecision !== 'pending' && (
              <span className="muted-inline">
                You chose: {room.myDecision === 'forfeit' ? 'Cleared' : room.myDecision}
              </span>
            )}
          </div>
        )}

        {(roundPhase === 'drawing' || roundPhase === 'ready' || roundPhase === 'dealt') && (
          <>
            <button
              type="button"
              className="ghost"
              disabled={iAmBank}
              onClick={() => {
                unlockAudio();
                spawnChipFlight(10, mySeatIndex);
                onBet(10);
              }}
              title={iAmBank ? 'Bank does not bet against itself' : 'Bet against the Bank'}
            >
              {versusBank ? 'Bet $10 vs Bank' : 'Bet $10'}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={iAmBank}
              onClick={() => {
                unlockAudio();
                spawnChipFlight(50, mySeatIndex, { burst: 3 });
                onBet(50);
              }}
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


        {room.myHand?.label &&
          inPlay &&
          (!peekEnabled || myCardsPeeked) &&
          roundPhase !== 'drawing' && (
          <span className="hand-label-inline">
            {room.myHand.label}
            {room.myHand.multiplier > 1 ? ` · ×${room.myHand.multiplier}` : ''}
          </span>
        )}
      </div>

      <SqueezeModal
        open={Boolean(squeezeOpen && peekEnabled && myHandCards.length > 0)}
        cards={myHandCards}
        seatIndex={mySeatIndex}
        peekedMap={peekedCards}
        onDismiss={() => setSqueezeOpen(false)}
        onCardPeeked={(i, card) => {
          if (mySeatIndex == null) return;
          markCardPeeked(mySeatIndex, i, card);
        }}
        showActions={allowsHit && roundPhase === 'drawing'}
        canHit={canHit}
        canStay={canStay}
        onHit={onHit}
        onStay={onStay}
        handPoints={myCardsPeeked ? room.myHand?.points : undefined}
        handLabel={myCardsPeeked ? room.myHand?.label : undefined}
        isNatural={Boolean(myCardsPeeked && room.myHand?.natural)}
        myDecision={room.myDecision}
        canForfeit={Boolean(room.canForfeit || canStay)}
        onForfeit={onForfeit}
      />
    </div>
  );
}
