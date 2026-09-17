import { useEffect, useMemo, useRef, useState } from 'react';
import { fx, unlockAudio } from '../fx';
import { socket } from '../socket';
import {
  MAIN_PATH_52,
  COLOR_HEX,
  COLOR_SOFT,
  SAFE_CELLS,
  tokenGridPos,
  cellToPercent,
  buildMoveSteps,
  homeColorAt,
  startColorAtMainIndex,
  laneColorAtMainIndex,
} from './ludoBoardLayout';
import './LudoBoard.css';

const GRID = 15;
const TURN_SECONDS = 30;

const DICE_PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function cellType(r, c) {
  if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return 'center';
  if (r <= 5 && c <= 5) return 'yard-green';
  if (r <= 5 && c >= 9) return 'yard-yellow';
  if (r >= 9 && c <= 5) return 'yard-red';
  if (r >= 9 && c >= 9) return 'yard-blue';
  if ((r >= 6 && r <= 8) || (c >= 6 && c <= 8)) return 'path';
  return 'empty';
}

function DiceFace({ value, spinning }) {
  const pips = DICE_PIPS[value] || [];
  return (
    <div className={`ludo-dice-face ${spinning ? 'is-spinning' : ''}`} aria-label={`Dice ${value || ''}`}>
      <div className="ludo-dice-grid">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={pips.includes(i) ? 'pip on' : 'pip'} />
        ))}
      </div>
    </div>
  );
}

/**
 * Premium Ludo table — vibrant board, dice tumble, sliding tokens, turn timer.
 */
export function LudoBoard({ room, socketId, onRoll, onMove }) {
  const [diceSpin, setDiceSpin] = useState(false);
  const [displayRoll, setDisplayRoll] = useState(null);
  const [turnLeft, setTurnLeft] = useState(TURN_SECONDS);
  const [animOverrides, setAnimOverrides] = useState({}); // tokenId -> {left, top}
  const [captureBurst, setCaptureBurst] = useState(null);
  const [trail, setTrail] = useState(null); // { color, cells: [{r,c}] }
  const [turnToast, setTurnToast] = useState(false);
  const animRef = useRef(0);
  const seenTurnRef = useRef(null);
  const ludo = room.ludo || {};
  const isMyTurn = ludo.turnPlayerId === socketId;
  const pendingRoll = ludo.pendingRoll;
  const legalMoves = ludo.legalMoves || [];
  const legalIds = useMemo(() => new Set(legalMoves.map((m) => m.tokenId)), [legalMoves]);
  const winnerId = ludo.winnerId;
  const myColor = ludo.colors?.[socketId];
  const players = useMemo(() => {
    const list = Array.isArray(room.players) ? [...room.players] : [];
    list.sort((a, b) => Number(b.id === socketId) - Number(a.id === socketId));
    return list;
  }, [room.players, socketId]);
  const turnPlayer = players.find((p) => p.id === ludo.turnPlayerId);
  const turnColor = ludo.colors?.[ludo.turnPlayerId] || myColor || 'red';
  const canRoll =
    isMyTurn && pendingRoll == null && !diceSpin && !(winnerId && ludo.rankings?.includes(socketId));

  // Turn timer resets whenever the active seat changes
  useEffect(() => {
    setTurnLeft(TURN_SECONDS);
    const id = setInterval(() => {
      setTurnLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [ludo.turnPlayerId, ludo.lastRoll, ludo.pendingRoll]);

  useEffect(() => {
    if (winnerId || !ludo.turnPlayerId) return undefined;
    if (!isMyTurn) {
      seenTurnRef.current = null;
      return undefined;
    }
    if (seenTurnRef.current === ludo.turnPlayerId) return undefined;
    seenTurnRef.current = ludo.turnPlayerId;
    setTurnToast(true);
    unlockAudio();
    fx.reveal();
    const id = window.setTimeout(() => setTurnToast(false), 2400);
    return () => window.clearTimeout(id);
  }, [isMyTurn, ludo.turnPlayerId, winnerId]);

  useEffect(() => {
    const onRolled = (payload = {}) => {
      setDiceSpin(true);
      unlockAudio();
      fx.tap();
      let n = 0;
      const iv = setInterval(() => {
        setDisplayRoll(1 + Math.floor(Math.random() * 6));
        n += 1;
        if (n > 10) {
          clearInterval(iv);
          setDisplayRoll(payload.roll);
          setDiceSpin(false);
          fx.reveal();
        }
      }, 55);
    };

    const onMoved = (payload = {}) => {
      unlockAudio();
      const tokenId = payload.tokenId;
      const color = payload.color || ludo.colors?.[payload.playerId];
      const from = payload.from;
      const to = payload.to;
      const steps = buildMoveSteps(color, from, to, payload.tokenIndex ?? 0);
      const seq = (animRef.current += 1);
      if (color && steps.length) {
        setTrail({ color, cells: steps });
      }

      if (steps.length > 1) {
        let i = 0;
        const tick = () => {
          if (animRef.current !== seq) return;
          const pos = steps[i];
          const pct = cellToPercent(pos);
          if (pct) {
            setAnimOverrides((prev) => ({ ...prev, [tokenId]: pct }));
          }
          if (color) {
            setTrail({ color, cells: steps.slice(0, i + 1) });
          }
          i += 1;
          if (i < steps.length) {
            setTimeout(tick, 90);
          } else {
            setTimeout(() => {
              if (animRef.current !== seq) return;
              setAnimOverrides((prev) => {
                const next = { ...prev };
                delete next[tokenId];
                return next;
              });
              setTrail(null);
            }, 280);
          }
        };
        tick();
      } else {
        setTimeout(() => setTrail(null), 400);
      }

      if (payload.captured) {
        fx.lose();
        const cell = payload.captured;
        setCaptureBurst({
          id: Date.now(),
          color: cell.color || 'red',
        });
        setTimeout(() => setCaptureBurst(null), 700);
      } else {
        fx.slide();
      }
      if (payload.finished) fx.win();
    };

    socket.on('game:ludoRolled', onRolled);
    socket.on('game:ludoMoved', onMoved);
    return () => {
      socket.off('game:ludoRolled', onRolled);
      socket.off('game:ludoMoved', onMoved);
    };
  }, [ludo.colors]);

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

  const movePreviews = useMemo(() => {
    if (!legalMoves.length) return [];
    return legalMoves.map((m) => {
      const token = tokens.find((t) => t.id === m.tokenId);
      const color = token?.color || turnColor;
      const steps = buildMoveSteps(color, m.from, m.to, token?.index ?? 0);
      return { tokenId: m.tokenId, color, steps };
    });
  }, [legalMoves, tokens, turnColor]);

  const destMarkers = useMemo(
    () =>
      movePreviews
        .map((preview) => {
          const last = preview.steps[preview.steps.length - 1];
          const pct = cellToPercent(last);
          if (!pct) return null;
          return { tokenId: preview.tokenId, color: preview.color, pct };
        })
        .filter(Boolean),
    [movePreviews],
  );

  const handleRoll = () => {
    if (!isMyTurn || pendingRoll != null || diceSpin) return;
    unlockAudio();
    setDiceSpin(true);
    onRoll?.();
  };

  const handleTokenClick = (token) => {
    if (!isMyTurn || pendingRoll == null) return;
    if (!legalIds.has(token.id)) return;
    if (animOverrides[token.id]) return;
    unlockAudio();
    fx.tap();
    onMove?.(token.id);
  };

  const touchHandledRef = useRef(false);
  const handleTokenPointer = (e, token) => {
    if (e.pointerType !== 'touch') return;
    touchHandledRef.current = true;
    handleTokenClick(token);
  };
  const handleTokenMouseClick = (token) => {
    if (touchHandledRef.current) {
      touchHandledRef.current = false;
      return;
    }
    handleTokenClick(token);
  };

  const timerPct = (turnLeft / TURN_SECONDS) * 100;

  return (
    <div className="ludo-stage-board">
      <div className="ludo-felt">
        {turnToast && !winnerId && (
          <div className="ludo-turn-toast" role="status" aria-live="polite">
            Your turn
          </div>
        )}
        <div className="ludo-table-wrap">
          <aside className="ludo-sidebar">
            {players.map((p) => {
              const color = ludo.colors?.[p.id] || 'red';
              const active = ludo.turnPlayerId === p.id;
              const isMe = p.id === socketId;
              const finished = p.finishedTokens || 0;
              const initials = (p.name || '?').slice(0, 2).toUpperCase();
              return (
                <div
                  key={p.id}
                  className={`ludo-player-card color-${color} ${active ? 'is-turn' : ''} ${isMe ? 'is-you' : ''}`}
                >
                  <div
                    className="ludo-avatar"
                    style={{
                      borderColor: COLOR_HEX[color],
                      background: `linear-gradient(145deg, ${COLOR_SOFT[color]}, ${COLOR_HEX[color]})`,
                    }}
                  >
                    {initials}
                  </div>
                  <div className="ludo-player-meta">
                    <strong>
                      {p.name}
                      {isMe ? ' (you)' : ''}
                    </strong>
                    <span className="ludo-player-sub">
                      {color} · {finished}/4 home
                      {active && <em className="ludo-turn-badge">Turn</em>}
                    </span>
                    {active && (
                      <div className="ludo-mini-timer" aria-hidden="true">
                        <i style={{ width: `${timerPct}%`, background: COLOR_HEX[color] }} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </aside>

          <div className="ludo-board-frame">
            <div className="ludo-board-glow" aria-hidden="true" />
            <div className="ludo-board-stack">
              <div className="ludo-board" role="img" aria-label="Ludo board">
              {Array.from({ length: GRID * GRID }, (_, i) => {
                const r = Math.floor(i / GRID);
                const c = i % GRID;
                const type = cellType(r, c);
                const mainIdx = MAIN_PATH_52.findIndex((p) => p.r === r && p.c === c);
                const isSafe = mainIdx >= 0 && SAFE_CELLS.has(mainIdx);
                const homeColor = homeColorAt(r, c);
                const laneColor = mainIdx >= 0 && type === 'path' ? laneColorAtMainIndex(mainIdx) : null;
                const startColor = type === 'path' ? startColorAtMainIndex(mainIdx) : null;
                const isStart = Boolean(startColor);
                return (
                  <div
                    key={`${r}-${c}`}
                    className={[
                      'ludo-cell',
                      type,
                      isSafe ? 'is-safe' : '',
                      homeColor ? `home-${homeColor}` : '',
                      laneColor ? `lane-${laneColor}` : '',
                      startColor ? `start-${startColor}` : '',
                      isStart ? 'is-start' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {isSafe && <span className="ludo-star" aria-hidden="true" />}
                  </div>
                );
              })}

              {/* Center home triangles */}
              <div className="ludo-home-center" aria-hidden="true">
                <span className="tri red" />
                <span className="tri green" />
                <span className="tri yellow" />
                <span className="tri blue" />
              </div>

              {/* Yard pads */}
              {['green', 'yellow', 'red', 'blue'].map((color) => (
                <div key={color} className={`ludo-yard-pad yard-${color}`} aria-hidden="true">
                  <div className="ludo-yard-inner">
                    {[0, 1, 2, 3].map((n) => (
                      <span key={n} className="ludo-yard-dot" />
                    ))}
                  </div>
                </div>
              ))}

              {trail?.cells?.map((pos, i) => {
                const pct = cellToPercent(pos);
                if (!pct) return null;
                return (
                  <span
                    key={`trail-${i}-${pos.r}-${pos.c}`}
                    className={`ludo-move-mark is-trail color-${trail.color}`}
                    style={{
                      left: pct.left,
                      top: pct.top,
                      '--token': COLOR_HEX[trail.color],
                    }}
                    aria-hidden="true"
                  />
                );
              })}

              {!trail &&
                destMarkers.map((d) => (
                  <button
                    key={`dest-${d.tokenId}`}
                    type="button"
                    className={`ludo-move-mark is-dest color-${d.color}`}
                    style={{
                      left: d.pct.left,
                      top: d.pct.top,
                      '--token': COLOR_HEX[d.color],
                    }}
                    onClick={() => {
                      const tok = tokens.find((t) => t.id === d.tokenId);
                      if (tok) handleTokenClick(tok);
                    }}
                    aria-label={`Move ${d.color} token here`}
                  />
                ))}

              {tokens.map((t) => {
                if (!t.pos && !animOverrides[t.id]) return null;
                const movable = legalIds.has(t.id);
                const override = animOverrides[t.id];
                const pct = override || cellToPercent(t.pos);
                if (!pct) return null;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`ludo-token color-${t.color} ${movable ? 'is-movable' : ''} ${
                      override ? 'is-sliding' : ''
                    }`}
                    style={{
                      left: pct.left,
                      top: pct.top,
                      '--token': COLOR_HEX[t.color],
                      '--token-soft': COLOR_SOFT[t.color],
                    }}
                    disabled={!movable}
                    onClick={() => handleTokenMouseClick(t)}
                    onPointerUp={(e) => handleTokenPointer(e, t)}
                    aria-label={`${t.color} token ${t.index + 1}`}
                  >
                    <span className="ludo-token-hit" aria-hidden="true" />
                    <span className="ludo-token-core" />
                  </button>
                );
              })}

              {captureBurst && (
                <div className={`ludo-capture-burst color-${captureBurst.color}`} key={captureBurst.id} />
              )}
            </div>
            </div>
          </div>
        </div>

        <div className="ludo-bottom-dock">
          <button
            type="button"
            className={`ludo-dock-dice ${canRoll ? 'is-live' : ''} ${diceSpin ? 'is-rolling' : ''} ${isMyTurn ? 'is-mine' : ''}`}
            disabled={!canRoll}
            onClick={handleRoll}
            aria-label={canRoll ? 'Roll dice' : 'Dice'}
          >
            <DiceFace value={displayRoll} spinning={diceSpin} />
            <span className="ludo-dock-dice-label">
              {pendingRoll != null && isMyTurn
                ? pendingRoll
                : canRoll
                  ? 'Roll'
                  : displayRoll || '—'}
            </span>
          </button>
          <div className="ludo-dock-meta">
            <strong className={isMyTurn ? 'is-mine' : ''}>
              {winnerId
                ? `Winner · ${players.find((p) => p.id === winnerId)?.name || 'Player'}`
                : isMyTurn
                  ? 'Your turn'
                  : `${turnPlayer?.name || 'Player'}'s turn`}
            </strong>
            <p className="ludo-hint">
              {pendingRoll != null && isMyTurn
                ? `Tap a glowing token · move ${pendingRoll}`
                : canRoll
                  ? 'Tap the dice below to roll'
                  : `${turnLeft}s left`}
            </p>
            {myColor && <p className="ludo-hint you-are">You are {myColor}</p>}
            {ludo.rankings?.length > 0 && (
              <ol className="ludo-rankings">
                {ludo.rankings.map((id, i) => (
                  <li key={id}>
                    #{i + 1} {players.find((p) => p.id === id)?.name || 'Player'}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
