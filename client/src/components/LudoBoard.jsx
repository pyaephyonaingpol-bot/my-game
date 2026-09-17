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
  cellStackKey,
  stackOffset,
  buildMoveSteps,
  homeColorAt,
  startColorAtMainIndex,
  laneColorAtMainIndex,
} from './ludoBoardLayout';
import './LudoBoard.css';

const GRID = 15;
const TURN_SECONDS = 30;
const YARD_COLORS = ['green', 'yellow', 'red', 'blue'];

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

function TokenPiece({
  token,
  movable,
  selected,
  sliding,
  inYard,
  style,
  onClick,
  onPointerUp,
}) {
  return (
    <button
      type="button"
      className={`ludo-token color-${token.color} ${inYard ? 'in-yard' : ''} ${movable ? 'is-movable' : ''} ${
        selected ? 'is-selected' : ''
      } ${sliding ? 'is-sliding' : ''}`}
      style={style}
      aria-disabled={!movable}
      onClick={onClick}
      onPointerUp={onPointerUp}
      aria-label={`${token.color} token ${token.index + 1}${movable ? ', can move' : ''}`}
    >
      <span className="ludo-token-hit" aria-hidden="true" />
      <span className="ludo-token-core">
        <span className="ludo-token-num">{token.index + 1}</span>
      </span>
    </button>
  );
}

const ROLL_TICK_MS = 110;
const ROLL_MIN_MS = 1000;
const ROLL_HOLD_MS = 1400;

/**
 * Online Ludo table — full board visible, pick any legal token, dice pops on your turn.
 */
export function LudoBoard({ room, socketId, onRoll, onMove }) {
  const [diceSpin, setDiceSpin] = useState(false);
  const [rollPhase, setRollPhase] = useState('idle');
  const [displayRoll, setDisplayRoll] = useState(null);
  const [resultNote, setResultNote] = useState('');
  const [turnLeft, setTurnLeft] = useState(TURN_SECONDS);
  const [animOverrides, setAnimOverrides] = useState({});
  const [captureBurst, setCaptureBurst] = useState(null);
  const [trail, setTrail] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const animRef = useRef(0);
  const rollTimerRef = useRef(null);
  const rollHoldRef = useRef(null);
  const pendingResultRef = useRef(null);
  const rollStartedRef = useRef(0);
  const lastRollAtStartRef = useRef(null);
  const lastRollRef = useRef(null);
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
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const canRoll =
    isMyTurn &&
    pendingRoll == null &&
    rollPhase === 'idle' &&
    !diceSpin &&
    !(winnerId && ludo.rankings?.includes(socketId));
  const showDicePop = Boolean(
    !winnerId && (canRoll || rollPhase === 'rolling' || rollPhase === 'result'),
  );

  lastRollRef.current = ludo.lastRoll;

  const landFromResult = (result) => {
    if (!result || rollHoldRef.current) return;
    if (rollTimerRef.current) {
      clearInterval(rollTimerRef.current);
      rollTimerRef.current = null;
    }
    const latest = pendingResultRef.current || result;
    const moves = latest.legalMoves || [];
    const roll = Number(latest.roll) || 1;
    const passed = moves.length === 0 && roll !== 6;
    setDisplayRoll(roll);
    setDiceSpin(false);
    setRollPhase('result');
    setResultNote(passed ? 'No move' : moves.length === 1 ? 'Moving…' : moves.length ? 'Pick a token' : 'Roll again');
    fx.reveal();
    rollHoldRef.current = setTimeout(() => {
      rollHoldRef.current = null;
      setRollPhase('idle');
      if (moves.length === 1) {
        onMoveRef.current?.(moves[0].tokenId);
      }
    }, ROLL_HOLD_MS);
  };
  const landFromResultRef = useRef(landFromResult);
  landFromResultRef.current = landFromResult;

  const startTumble = () => {
    if (rollTimerRef.current) return;
    pendingResultRef.current = null;
    lastRollAtStartRef.current = lastRollRef.current;
    rollStartedRef.current = Date.now();
    setRollPhase('rolling');
    setDiceSpin(true);
    if (rollHoldRef.current) {
      clearTimeout(rollHoldRef.current);
      rollHoldRef.current = null;
    }
    rollTimerRef.current = setInterval(() => {
      const result = pendingResultRef.current;
      if (result && Date.now() - rollStartedRef.current >= ROLL_MIN_MS) {
        landFromResultRef.current(result);
        return;
      }
      setDisplayRoll((prev) => {
        const n = Number(prev) || 0;
        return n >= 6 ? 1 : n + 1;
      });
    }, ROLL_TICK_MS);
  };

  useEffect(() => {
    setTurnLeft(TURN_SECONDS);
    const id = setInterval(() => {
      setTurnLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [ludo.turnPlayerId, ludo.lastRoll, ludo.pendingRoll]);

  useEffect(() => {
    if (legalMoves.length === 1) {
      setSelectedId(legalMoves[0].tokenId);
      return;
    }
    setSelectedId((prev) => (prev && legalIds.has(prev) ? prev : null));
  }, [legalMoves, legalIds]);

  useEffect(() => {
    const onRolled = (payload = {}) => {
      if (payload.playerId && payload.playerId !== socketId) {
        setDisplayRoll(payload.roll);
        return;
      }
      pendingResultRef.current = payload;
      if (!rollTimerRef.current && !rollHoldRef.current) {
        startTumble();
        pendingResultRef.current = payload;
      }
    };

    const onMoved = (payload = {}) => {
      unlockAudio();
      const tokenId = payload.tokenId;
      const color = payload.color || ludo.colors?.[payload.playerId];
      const from = payload.from;
      const to = payload.to;
      const steps = buildMoveSteps(color, from, to, payload.tokenIndex ?? 0);
      const seq = (animRef.current += 1);
      setSelectedId(null);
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
        setCaptureBurst({
          id: Date.now(),
          color: payload.captured.color || 'red',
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
  }, [ludo.colors, socketId]);

  useEffect(() => {
    return () => {
      if (rollTimerRef.current) clearInterval(rollTimerRef.current);
      if (rollHoldRef.current) clearTimeout(rollHoldRef.current);
    };
  }, []);

  useEffect(() => {
    if (ludo.lastRoll != null && rollPhase === 'idle' && !diceSpin) {
      setDisplayRoll(ludo.lastRoll);
    }
  }, [ludo.lastRoll, diceSpin, rollPhase]);

  useEffect(() => {
    if (rollPhase !== 'rolling') return;
    if (pendingResultRef.current) return;
    if (pendingRoll != null) {
      pendingResultRef.current = { roll: pendingRoll, legalMoves, passed: false };
    } else if (ludo.lastRoll != null && ludo.lastRoll !== lastRollAtStartRef.current) {
      const prev = pendingResultRef.current;
      if (!prev || prev.passed) {
        pendingResultRef.current = {
          roll: ludo.lastRoll,
          legalMoves,
          passed: legalMoves.length === 0,
        };
      }
    }
    const result = pendingResultRef.current;
    if (!result) return;
    const wait = Math.max(0, ROLL_MIN_MS - (Date.now() - rollStartedRef.current));
    const id = setTimeout(() => landFromResultRef.current(pendingResultRef.current), wait);
    return () => clearTimeout(id);
  }, [rollPhase, pendingRoll, ludo.lastRoll, legalMoves]);

  const tokens = useMemo(() => {
    const list = [];
    const byPlayer = ludo.tokens || {};
    for (const [playerId, toks] of Object.entries(byPlayer)) {
      for (const t of toks) {
        const pos = tokenGridPos(t);
        list.push({ ...t, playerId, pos });
      }
    }
    const groups = new Map();
    for (const t of list) {
      const key = cellStackKey(t.pos);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t.id);
    }
    return list.map((t) => {
      const group = groups.get(cellStackKey(t.pos)) || [t.id];
      const idx = group.indexOf(t.id);
      const off = stackOffset(idx, group.length);
      return { ...t, stackCount: group.length, stackIndex: idx, off };
    });
  }, [ludo.tokens]);

  const selectedMove = legalMoves.find((m) => m.tokenId === selectedId) || null;
  const selectedPreview = useMemo(() => {
    if (!selectedMove) return null;
    const token = tokens.find((t) => t.id === selectedMove.tokenId);
    const color = token?.color || turnColor;
    const steps = buildMoveSteps(color, selectedMove.from, selectedMove.to, token?.index ?? 0);
    return { tokenId: selectedMove.tokenId, color, steps };
  }, [selectedMove, tokens, turnColor]);

  const destPct = useMemo(() => {
    const last = selectedPreview?.steps?.[selectedPreview.steps.length - 1];
    return cellToPercent(last);
  }, [selectedPreview]);

  const handleRoll = () => {
    if (!canRoll) return;
    unlockAudio();
    fx.tap();
    startTumble();
    onRoll?.();
  };

  const rollLabel =
    rollPhase === 'rolling'
      ? 'Rolling…'
      : rollPhase === 'result'
        ? `You rolled ${displayRoll}${resultNote ? ` · ${resultNote}` : ''}`
        : 'Tap to roll';

  const commitMove = (tokenId) => {
    if (!isMyTurn || pendingRoll == null) return;
    if (!legalIds.has(tokenId)) return;
    if (animOverrides[tokenId]) return;
    unlockAudio();
    fx.tap();
    onMove?.(tokenId);
  };

  const handleTokenClick = (token) => {
    if (!isMyTurn || pendingRoll == null) return;
    if (!legalIds.has(token.id)) return;
    if (selectedId === token.id) {
      commitMove(token.id);
      return;
    }
    setSelectedId(token.id);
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
  const playerByColor = useMemo(() => {
    const map = {};
    for (const p of players) {
      const color = ludo.colors?.[p.id];
      if (color) map[color] = p;
    }
    return map;
  }, [players, ludo.colors]);

  return (
    <div className="ludo-stage-board">
      <div className="ludo-felt">
        {showDicePop && (
          <div className="ludo-dice-pop" role="dialog" aria-label="Your turn — roll the dice">
            <div className="ludo-dice-pop-zoom">
              <p className="ludo-dice-pop-kicker">
                {rollPhase === 'rolling' ? 'Rolling' : rollPhase === 'result' ? `Rolled ${displayRoll}` : 'Your turn'}
              </p>
              <button
                type="button"
                className={`ludo-dice-pop-btn ${canRoll ? 'is-live' : ''} ${
                  rollPhase === 'rolling' ? 'is-rolling' : ''
                } ${rollPhase === 'result' ? 'is-result' : ''}`}
                disabled={!canRoll}
                onClick={handleRoll}
              >
                <DiceFace value={displayRoll || 6} spinning={rollPhase === 'rolling'} />
                <span>{rollLabel}</span>
              </button>
              <p className="ludo-dice-pop-sub">
                {rollPhase === 'result'
                  ? resultNote || 'Remember this number — then move a token'
                  : `${turnLeft}s left`}
              </p>
            </div>
          </div>
        )}

        <div className="ludo-board-frame">
          <div className="ludo-board-glow" aria-hidden="true" />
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

            <div className="ludo-home-center" aria-hidden="true">
              <span className="tri red" />
              <span className="tri green" />
              <span className="tri yellow" />
              <span className="tri blue" />
            </div>

            {YARD_COLORS.map((color) => {
              const p = playerByColor[color];
              const active = p && ludo.turnPlayerId === p.id;
              const isMe = p?.id === socketId;
              return (
                <div key={color} className={`ludo-yard-pad yard-${color}`} aria-hidden={!p}>
                  <div className="ludo-yard-inner">
                    {[0, 1, 2, 3].map((n) => {
                      const tok = tokens.find(
                        (t) => t.color === color && t.index === n && t.zone === 'yard' && !animOverrides[t.id],
                      );
                      return (
                        <span key={n} className={`ludo-yard-dot ${tok ? 'has-token' : ''}`}>
                          {tok && (
                            <TokenPiece
                              token={tok}
                              inYard
                              movable={legalIds.has(tok.id)}
                              selected={selectedId === tok.id}
                              style={{
                                '--token': COLOR_HEX[tok.color],
                                '--token-soft': COLOR_SOFT[tok.color],
                              }}
                              onClick={() => handleTokenMouseClick(tok)}
                              onPointerUp={(e) => handleTokenPointer(e, tok)}
                            />
                          )}
                        </span>
                      );
                    })}
                  </div>
                  {p && (
                    <div
                      className={`ludo-yard-seat ${active ? 'is-turn' : ''} ${isMe ? 'is-you' : ''}`}
                      style={{ '--seat': COLOR_HEX[color] }}
                    >
                      <strong>{isMe ? 'You' : (p.name || '?').slice(0, 10)}</strong>
                      <span>{p.finishedTokens || 0}/4</span>
                      {active && (
                        <i className="ludo-yard-timer" style={{ width: `${timerPct}%`, background: COLOR_HEX[color] }} />
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {(trail?.cells || selectedPreview?.steps || []).map((pos, i, arr) => {
              if (trail && i === arr.length - 1) return null;
              if (!trail && (i === 0 || i === arr.length - 1)) return null;
              const pct = cellToPercent(pos);
              if (!pct) return null;
              const color = trail?.color || selectedPreview?.color;
              return (
                <span
                  key={`trail-${i}-${pos.r}-${pos.c}`}
                  className={`ludo-move-mark is-trail color-${color}`}
                  style={{
                    left: pct.left,
                    top: pct.top,
                    '--token': COLOR_HEX[color],
                  }}
                  aria-hidden="true"
                />
              );
            })}

            {destPct && selectedMove && !trail && (
              <button
                type="button"
                className={`ludo-move-mark is-dest color-${selectedPreview.color}`}
                style={{
                  left: destPct.left,
                  top: destPct.top,
                  '--token': COLOR_HEX[selectedPreview.color],
                }}
                onClick={() => commitMove(selectedMove.tokenId)}
                aria-label={`Move token ${selectedMove.tokenId} here`}
              />
            )}

            {tokens.map((t) => {
              const inYard = t.zone === 'yard' && !animOverrides[t.id];
              if (inYard) return null;
              if (!t.pos && !animOverrides[t.id]) return null;
              const movable = legalIds.has(t.id);
              const override = animOverrides[t.id];
              const base =
                override ||
                cellToPercent({
                  r: t.pos.r + (override ? 0 : t.off.dr),
                  c: t.pos.c + (override ? 0 : t.off.dc),
                });
              if (!base) return null;
              const selected = selectedId === t.id;
              return (
                <TokenPiece
                  key={t.id}
                  token={t}
                  movable={movable}
                  selected={selected}
                  sliding={Boolean(override)}
                  style={{
                    left: base.left,
                    top: base.top,
                    '--token': COLOR_HEX[t.color],
                    '--token-soft': COLOR_SOFT[t.color],
                    zIndex: override ? 14 : selected ? 16 : movable ? 12 : 8,
                  }}
                  onClick={() => handleTokenMouseClick(t)}
                  onPointerUp={(e) => handleTokenPointer(e, t)}
                />
              );
            })}

            {captureBurst && (
              <div className={`ludo-capture-burst color-${captureBurst.color}`} key={captureBurst.id} />
            )}
          </div>
        </div>

        <div className="ludo-move-bar" hidden={Boolean(showDicePop)}>
          {pendingRoll != null && isMyTurn ? (
            <>
              <DiceFace value={pendingRoll} />
              <div className="ludo-move-copy">
                <strong>
                  {selectedId
                    ? `Token ${(tokens.find((t) => t.id === selectedId)?.index ?? 0) + 1} selected`
                    : 'Pick a token'}
                </strong>
                <p>
                  Rolled {pendingRoll}. Tap a numbered token to send it there.
                </p>
              </div>
              <div className="ludo-token-picker">
                {legalMoves.map((m) => {
                  const tok = tokens.find((t) => t.id === m.tokenId);
                  const n = (tok?.index ?? 0) + 1;
                  const color = tok?.color || turnColor;
                  return (
                    <button
                      key={m.tokenId}
                      type="button"
                      className={`ludo-pick ${selectedId === m.tokenId ? 'is-selected' : ''}`}
                      style={{ '--token': COLOR_HEX[color], '--token-soft': COLOR_SOFT[color] }}
                      onClick={() => commitMove(m.tokenId)}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="ludo-wait-line">
              {winnerId
                ? `Winner · ${players.find((p) => p.id === winnerId)?.name || 'Player'}`
                : `${turnPlayer?.name || 'Player'}'s turn`}
              {myColor ? ` · You are ${myColor}` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
