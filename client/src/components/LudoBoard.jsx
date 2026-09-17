import { useEffect, useMemo, useState } from 'react';
import { fx, unlockAudio } from '../fx';
import { socket } from '../socket';
import {
  MAIN_PATH_52,
  HOME_PATH,
  YARD_SLOTS,
  COLOR_HEX,
  SAFE_CELLS,
  tokenGridPos,
} from './ludoBoardLayout';
import './LudoBoard.css';

const GRID = 15;

function cellType(r, c) {
  // Center home triangle zone
  if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return 'center';
  // Yards
  if (r <= 5 && c <= 5) return 'yard-green';
  if (r <= 5 && c >= 9) return 'yard-yellow';
  if (r >= 9 && c <= 5) return 'yard-red';
  if (r >= 9 && c >= 9) return 'yard-blue';
  // Cross arms
  if ((r >= 6 && r <= 8) || (c >= 6 && c <= 8)) return 'path';
  return 'empty';
}

/**
 * Premium Ludo board with dice, tokens, capture, and turn highlights.
 */
export function LudoBoard({ room, socketId, onRoll, onMove }) {
  const [diceSpin, setDiceSpin] = useState(false);
  const [displayRoll, setDisplayRoll] = useState(null);
  const ludo = room.ludo || {};
  const isMyTurn = ludo.turnPlayerId === socketId;
  const pendingRoll = ludo.pendingRoll;
  const legalMoves = ludo.legalMoves || [];
  const legalIds = useMemo(() => new Set(legalMoves.map((m) => m.tokenId)), [legalMoves]);
  const winnerId = ludo.winnerId;
  const myColor = ludo.colors?.[socketId];

  useEffect(() => {
    const onRolled = (payload = {}) => {
      setDiceSpin(true);
      unlockAudio();
      fx.tap();
      let n = 0;
      const iv = setInterval(() => {
        setDisplayRoll(1 + Math.floor(Math.random() * 6));
        n += 1;
        if (n > 8) {
          clearInterval(iv);
          setDisplayRoll(payload.roll);
          setDiceSpin(false);
          fx.reveal();
        }
      }, 50);
    };
    const onMoved = (payload = {}) => {
      unlockAudio();
      if (payload.captured) fx.lose();
      else fx.slide();
      if (payload.finished) fx.win();
    };
    socket.on('game:ludoRolled', onRolled);
    socket.on('game:ludoMoved', onMoved);
    return () => {
      socket.off('game:ludoRolled', onRolled);
      socket.off('game:ludoMoved', onMoved);
    };
  }, []);

  useEffect(() => {
    if (ludo.lastRoll != null && !diceSpin) setDisplayRoll(ludo.lastRoll);
  }, [ludo.lastRoll, diceSpin]);

  const tokens = useMemo(() => {
    const list = [];
    const byPlayer = ludo.tokens || {};
    for (const [playerId, toks] of Object.entries(byPlayer)) {
      for (const t of toks) {
        const pos = tokenGridPos(t);
        list.push({ ...t, playerId, pos });
      }
    }
    return list;
  }, [ludo.tokens]);

  const players = room.players || [];

  const handleRoll = () => {
    unlockAudio();
    setDiceSpin(true);
    onRoll?.();
  };

  const handleTokenClick = (token) => {
    if (!isMyTurn || pendingRoll == null) return;
    if (!legalIds.has(token.id)) return;
    unlockAudio();
    fx.tap();
    onMove?.(token.id);
  };

  return (
    <div className="ludo-stage-board">
      <div className="ludo-table-wrap">
        <aside className="ludo-sidebar">
          {players.map((p) => {
            const color = ludo.colors?.[p.id] || 'red';
            const active = ludo.turnPlayerId === p.id;
            const finished = p.finishedTokens || 0;
            return (
              <div
                key={p.id}
                className={`ludo-player-card color-${color} ${active ? 'is-turn' : ''}`}
              >
                <span className="ludo-player-swatch" style={{ background: COLOR_HEX[color] }} />
                <div>
                  <strong>
                    {p.name}
                    {p.id === socketId ? ' (you)' : ''}
                  </strong>
                  <span>
                    {color} · {finished}/4 home
                    {active ? ' · turn' : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </aside>

        <div className="ludo-board-frame">
          <div className="ludo-board" style={{ '--cols': GRID }}>
            {Array.from({ length: GRID * GRID }, (_, i) => {
              const r = Math.floor(i / GRID);
              const c = i % GRID;
              const type = cellType(r, c);
              const mainIdx = MAIN_PATH_52.findIndex((p) => p.r === r && p.c === c);
              const isSafe = mainIdx >= 0 && SAFE_CELLS.has(mainIdx);
              const isHome =
                Object.values(HOME_PATH).some((path) => path.some((p) => p.r === r && p.c === c));
              return (
                <div
                  key={`${r}-${c}`}
                  className={`ludo-cell ${type} ${isSafe ? 'is-safe' : ''} ${isHome ? 'is-home' : ''}`}
                  data-r={r}
                  data-c={c}
                >
                  {isSafe && <span className="ludo-star" aria-hidden="true">★</span>}
                </div>
              );
            })}

            {tokens.map((t) => {
              if (!t.pos) return null;
              const movable = legalIds.has(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`ludo-token color-${t.color} ${movable ? 'is-movable' : ''}`}
                  style={{
                    gridRow: t.pos.r + 1,
                    gridColumn: t.pos.c + 1,
                    background: COLOR_HEX[t.color],
                  }}
                  disabled={!movable}
                  onClick={() => handleTokenClick(t)}
                  aria-label={`${t.color} token ${t.index + 1}`}
                />
              );
            })}
          </div>
        </div>

        <div className="ludo-controls-panel">
          <div className={`ludo-dice ${diceSpin ? 'is-spinning' : ''}`} aria-live="polite">
            {displayRoll ?? '—'}
          </div>
          <button
            type="button"
            className="primary ludo-roll-btn"
            disabled={!isMyTurn || pendingRoll != null || Boolean(winnerId && winnerId === socketId)}
            onClick={handleRoll}
          >
            {pendingRoll != null ? 'Pick a token' : isMyTurn ? 'Roll dice' : 'Waiting…'}
          </button>
          {pendingRoll != null && isMyTurn && (
            <p className="ludo-hint">Tap a glowing token to move {pendingRoll} steps</p>
          )}
          {myColor && <p className="ludo-hint">You are {myColor}</p>}
          {winnerId && (
            <p className="ludo-winner">
              Winner: {players.find((p) => p.id === winnerId)?.name || 'Player'}
              {ludo.rankings?.length > 1 ? ` · Rankings ${ludo.rankings.length}` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
