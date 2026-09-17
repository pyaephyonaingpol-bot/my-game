import { useEffect, useState } from 'react';
import './GameHistory.css';

function outcomeLabel(entry, socketId) {
  if (!entry) return '—';
  if (entry.forfeit) return 'Cleared';
  if (entry.won) return 'Win';
  if (entry.tied) return 'Tie';
  if (entry.lost) return 'Loss';
  if (Array.isArray(entry.winnerIds) && socketId) {
    return entry.winnerIds.includes(socketId) ? 'Win' : 'Loss';
  }
  return entry.result || 'Settled';
}

/**
 * Session history panel — past rounds, W/L, scores.
 */
export function GameHistory({ entries = [], socketId, open, onClose }) {
  const [tab, setTab] = useState('rounds');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const wins = entries.filter((e) => outcomeLabel(e, socketId) === 'Win').length;
  const losses = entries.filter((e) => outcomeLabel(e, socketId) === 'Loss').length;
  const clears = entries.filter((e) => outcomeLabel(e, socketId) === 'Cleared').length;
  const avgScore =
    entries.length === 0
      ? null
      : entries.reduce((sum, e) => sum + (Number(e.myPoints) || 0), 0) / entries.length;

  return (
    <div className="history-overlay" role="dialog" aria-modal="true" aria-label="Game history">
      <button type="button" className="history-scrim" onClick={onClose} aria-label="Close history" />
      <div className="history-panel">
        <header className="history-header">
          <div>
            <h2>History & Stats</h2>
            <p className="history-sub">This session at the table</p>
          </div>
          <button type="button" className="history-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="history-tabs">
          <button
            type="button"
            className={tab === 'rounds' ? 'is-active' : ''}
            onClick={() => setTab('rounds')}
          >
            Rounds
          </button>
          <button
            type="button"
            className={tab === 'stats' ? 'is-active' : ''}
            onClick={() => setTab('stats')}
          >
            Stats
          </button>
        </div>

        {tab === 'stats' ? (
          <div className="history-stats">
            <div className="history-stat">
              <span>Rounds</span>
              <strong>{entries.length}</strong>
            </div>
            <div className="history-stat win">
              <span>Wins</span>
              <strong>{wins}</strong>
            </div>
            <div className="history-stat lose">
              <span>Losses</span>
              <strong>{losses}</strong>
            </div>
            <div className="history-stat">
              <span>Cleared</span>
              <strong>{clears}</strong>
            </div>
            <div className="history-stat">
              <span>Avg score</span>
              <strong>{avgScore == null ? '—' : avgScore.toFixed(1)}</strong>
            </div>
          </div>
        ) : (
          <ul className="history-list">
            {entries.length === 0 && (
              <li className="history-empty">No settled rounds yet — play a hand to fill this log.</li>
            )}
            {entries.map((entry) => {
              const outcome = outcomeLabel(entry, socketId);
              return (
                <li key={entry.id} className={`history-row outcome-${outcome.toLowerCase()}`}>
                  <div className="history-row-main">
                    <span className="history-round">R{entry.round}</span>
                    <span className={`history-outcome`}>{outcome}</span>
                  </div>
                  <div className="history-row-meta">
                    <span>
                      You {entry.myPoints != null ? `${entry.myPoints} pts` : '—'}
                      {entry.myLabel ? ` · ${entry.myLabel}` : ''}
                    </span>
                    <span>
                      Bank {entry.bankPoints != null ? `${entry.bankPoints} pts` : '—'}
                      {entry.bankLabel ? ` · ${entry.bankLabel}` : ''}
                    </span>
                  </div>
                  {entry.payoutText && <div className="history-payout">{entry.payoutText}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
