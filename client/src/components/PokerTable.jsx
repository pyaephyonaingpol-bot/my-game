import { useEffect, useMemo, useState } from 'react';
import { CardBack, CardFace } from './Card';
import { fx, unlockAudio } from '../fx';
import { socket } from '../socket';
import './PokerTable.css';

const SEAT_STYLES = [
  { left: '50%', top: '88%' },
  { left: '11%', top: '58%' },
  { left: '22%', top: '16%' },
  { left: '78%', top: '16%' },
  { left: '89%', top: '58%' },
];

function visualIndex(seatIndex, mySeat) {
  if (seatIndex == null) return 0;
  if (mySeat == null) return seatIndex % 5;
  return (seatIndex - mySeat + 5) % 5;
}

function HoleCards({ cards, backs, size, fan }) {
  const count = cards?.length || backs || 0;
  if (!count) return null;
  return (
    <div className={`poker-hole poker-hole-${fan || size}`}>
      {cards
        ? cards.map((card, i) => (
            <CardFace key={`${card}-${i}`} card={card} size={size} className={`poker-hole-card i-${i}`} />
          ))
        : Array.from({ length: backs }).map((_, i) => (
            <CardBack key={i} size={size} className={`poker-hole-card i-${i}`} />
          ))}
    </div>
  );
}

/**
 * Casino Hold'em felt — fanned hole cards, 5-card board, burn pile, dealer puck.
 */
export function PokerTable({
  room,
  socketId,
  onStartRound,
  onFold,
  onCheck,
  onCall,
  onRaise,
}) {
  const [flyingChips, setFlyingChips] = useState([]);
  const [chipSeq, setChipSeq] = useState(0);

  const myPlayer = room.players?.find((p) => p.id === socketId);
  const mySeat = myPlayer?.seatIndex;
  const phase = room.roundPhase || 'waiting';
  const board = room.board || [];
  const pot = Number(room.pot || 0);
  const isToAct = Boolean(room.isToAct);
  const canFold = Boolean(room.canFold);
  const canCheck = Boolean(room.canCheck);
  const canCall = Boolean(room.canCall);
  const canRaise = Boolean(room.canRaise);
  const callAmount = Number(room.callAmount || 0);
  const inHand = phase !== 'waiting' && phase !== 'showdown';
  const isButton = room.buttonId === socketId || room.dealerId === socketId;
  const burnCount = Math.min(3, Number(room.burnCount || 0));

  const seats = useMemo(() => {
    const slots = room.seatSlots || [];
    return slots.map((slot, seatIndex) => {
      const player = room.players?.find((p) => p.id === slot.playerId);
      const hand = room.playerHands?.find((h) => h.playerId === slot.playerId);
      return { ...slot, seatIndex, player, hand };
    });
  }, [room.seatSlots, room.players, room.playerHands]);

  const spawnChip = (amount, fromSeat) => {
    unlockAudio();
    fx.bet();
    const id = `pk-${chipSeq}-${amount}-${Date.now()}`;
    setChipSeq((n) => n + 1);
    const style = SEAT_STYLES[visualIndex(fromSeat ?? mySeat, mySeat)];
    setFlyingChips((prev) => [...prev, { id, amount, left: style.left, top: style.top }]);
    setTimeout(() => {
      setFlyingChips((prev) => prev.filter((c) => c.id !== id));
    }, 520);
  };

  useEffect(() => {
    const onBet = (payload = {}) => {
      if (payload.playerId === socketId) return;
      const seat =
        payload.seatIndex ??
        room.players?.find((p) => p.id === payload.playerId)?.seatIndex ??
        0;
      spawnChip(payload.amount || 10, seat);
    };
    const onStreet = () => {
      fx.deal();
    };
    socket.on('game:betPlaced', onBet);
    socket.on('game:streetDealt', onStreet);
    return () => {
      socket.off('game:betPlaced', onBet);
      socket.off('game:streetDealt', onStreet);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socketId, room.players, mySeat]);

  const act = (fn, amount) => {
    unlockAudio();
    if (amount) spawnChip(amount, mySeat);
    fn?.();
  };

  return (
    <div className="poker-stage">
      <div className="poker-table" aria-label="Texas Hold'em table">
        <div className="poker-felt">
          <div className="poker-rail" aria-hidden="true" />

          <div className="poker-phase-pill">
            {(phase || 'waiting').toUpperCase()}
            {room.toActName ? ` · ${room.toActName}` : ''}
          </div>

          <div className="poker-pot">
            <span className="poker-pot-label">Pot</span>
            <strong>${pot.toFixed(0)}</strong>
            <div className="poker-pot-chips" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>

          <div className="poker-community">
            {burnCount > 0 && (
              <div className="poker-burns" title="Burn cards">
                {Array.from({ length: burnCount }).map((_, i) => (
                  <CardBack key={i} size="seat" className={`poker-burn i-${i}`} />
                ))}
              </div>
            )}
            <div className="poker-board">
              {[0, 1, 2, 3, 4].map((i) => {
                const card = board[i];
                return (
                  <div key={i} className={`poker-board-slot ${card ? 'has-card' : ''}`}>
                    {card ? <CardFace card={card} size="board" /> : <span className="poker-board-empty" />}
                  </div>
                );
              })}
            </div>
          </div>

          {flyingChips.map((chip) => (
            <div
              key={chip.id}
              className={`poker-flying-chip chip-${chip.amount}`}
              style={{ '--from-left': chip.left, '--from-top': chip.top }}
            >
              ${chip.amount}
            </div>
          ))}

          {seats.map((seat) => {
            if (!seat.occupied && !seat.player) return null;
            const v = visualIndex(seat.seatIndex, mySeat);
            const style = SEAT_STYLES[v];
            const isMe = seat.playerId === socketId;
            const isTurn = room.toAct === seat.playerId;
                const hole = isMe
                  ? room.myHand?.cards || (room.revealed ? seat.hand?.cards : null)
                  : null;
            const showBacks = !isMe && seat.hand?.cardCount > 0 && !seat.hand?.folded && inHand;
            const showRevealed = !isMe && seat.hand?.cards;
            const isDealerSeat = room.buttonId === seat.playerId;
            const isSb = room.sbId === seat.playerId;
            const isBb = room.bbId === seat.playerId;
            const cardSize = isMe ? 'hero' : 'poker';

            return (
              <div
                key={seat.seatIndex}
                className={`poker-seat ${isMe ? 'is-mine' : ''} ${isTurn ? 'is-turn' : ''} ${
                  seat.hand?.folded || seat.player?.folded ? 'is-folded' : ''
                }`}
                style={style}
              >
                <HoleCards
                  cards={hole || showRevealed || null}
                  backs={showBacks ? seat.hand.cardCount : 0}
                  size={cardSize}
                  fan={isMe ? 'hero' : 'op'}
                />
                <div className="poker-seat-meta">
                  {isDealerSeat && (
                    <span className="poker-puck" title="Dealer">
                      D
                    </span>
                  )}
                  {isSb && <span className="poker-blind sb">SB</span>}
                  {isBb && <span className="poker-blind bb">BB</span>}
                  <div className="poker-avatar">{(seat.player?.name || '?').slice(0, 2).toUpperCase()}</div>
                </div>
                <div className="poker-name">
                  {seat.player?.name || 'Empty'}
                  {isMe ? ' (you)' : ''}
                </div>
                <div className="poker-stack">${Number(seat.player?.balance || 0).toFixed(0)}</div>
                {Number(seat.player?.streetBet || 0) > 0 && (
                  <div className="poker-street-bet">${Number(seat.player.streetBet).toFixed(0)}</div>
                )}
                {(seat.hand?.folded || seat.player?.folded) && <div className="poker-tag">Fold</div>}
                {seat.hand?.label && room.revealed && <div className="poker-tag win">{seat.hand.label}</div>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="poker-controls">
        {phase === 'waiting' && (
          <button type="button" className="primary" disabled={!isButton} onClick={onStartRound}>
            Deal Hold&apos;em
          </button>
        )}

        {inHand && (
          <>
            <button
              type="button"
              className="ghost danger"
              disabled={!canFold || !isToAct}
              onClick={() => act(onFold)}
            >
              Fold
            </button>
            <button
              type="button"
              className="ghost"
              disabled={!canCheck || !isToAct}
              onClick={() => act(onCheck)}
            >
              Check
            </button>
            <button
              type="button"
              className="ghost"
              disabled={!canCall || !isToAct}
              onClick={() => act(onCall, callAmount || room.blinds?.big || 10)}
            >
              Call{callAmount ? ` $${callAmount}` : ''}
            </button>
            <button
              type="button"
              className="primary"
              disabled={!canRaise || !isToAct}
              onClick={() => act(() => onRaise(room.minRaise || 10), (callAmount || 0) + (room.minRaise || 10))}
            >
              Raise ${room.minRaise || 10}
            </button>
          </>
        )}

        {room.myHand?.label && inHand && (
          <span className="poker-hand-hint">{room.myHand.label}</span>
        )}
        {room.lastShowdown?.winnerIds && phase === 'waiting' && (
          <span className="poker-hand-hint">
            Hand complete
            {room.lastShowdown.foldWin ? ' — fold win' : ''}
          </span>
        )}
      </div>
    </div>
  );
}
