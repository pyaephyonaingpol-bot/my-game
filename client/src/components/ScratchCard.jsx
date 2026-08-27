import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCard, suitClass } from './cardUtils';
import './ScratchCard.css';

const REVEAL_THRESHOLD = 0.52;

/**
 * Large scratch-off card: rub with finger/mouse to erase a foil cover
 * and gradually reveal suit & rank underneath.
 */
export function ScratchCard({
  card,
  active = true,
  alreadyRevealed = false,
  onRevealProgress,
  onFullyRevealed,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const lastPt = useRef(null);
  const scratching = useRef(false);
  const revealedRef = useRef(alreadyRevealed);
  const [ready, setReady] = useState(false);
  const [cleared, setCleared] = useState(alreadyRevealed);
  const { rank, suit } = parseCard(card);

  const paintCover = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Metallic / foil scratch layer
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#5b2fb0');
    grad.addColorStop(0.45, '#7c4dff');
    grad.addColorStop(1, '#3b226e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle pattern
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
    ctx.restore();

    // Inner dashed frame
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.setLineDash([]);

    // Hint text
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = `700 ${Math.max(11, Math.round(w * 0.07))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCRATCH', w / 2, h / 2 - 8);
    ctx.font = `600 ${Math.max(9, Math.round(w * 0.045))}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('rub to reveal', w / 2, h / 2 + 14);

    setReady(true);
  }, []);

  useEffect(() => {
    revealedRef.current = alreadyRevealed;
    setCleared(alreadyRevealed);
    if (alreadyRevealed) return undefined;

    paintCover();
    const onResize = () => paintCover();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [card, alreadyRevealed, paintCover]);

  const sampleClearedRatio = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const { width, height } = canvas;
    if (!width || !height) return 0;

    const step = Math.max(4, Math.floor(Math.min(width, height) / 40));
    const data = ctx.getImageData(0, 0, width, height).data;
    let total = 0;
    let clear = 0;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        total += 1;
        const alpha = data[(y * width + x) * 4 + 3];
        if (alpha < 40) clear += 1;
      }
    }
    return total ? clear / total : 0;
  }, []);

  const finishReveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setCleared(true);
    onRevealProgress?.(1);
    onFullyRevealed?.(card);
  }, [card, onFullyRevealed, onRevealProgress]);

  const eraseAt = useCallback(
    (clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas || revealedRef.current || !active) return;

      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const ctx = canvas.getContext('2d');
      const radius = Math.max(14, Math.min(rect.width, rect.height) * 0.11);

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = radius * 2;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';

      if (lastPt.current) {
        ctx.beginPath();
        ctx.moveTo(lastPt.current.x, lastPt.current.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      lastPt.current = { x, y };

      const ratio = sampleClearedRatio();
      onRevealProgress?.(ratio);
      if (ratio >= REVEAL_THRESHOLD) {
        finishReveal();
      }
    },
    [active, finishReveal, onRevealProgress, sampleClearedRatio],
  );

  const onPointerDown = (e) => {
    if (!active || cleared || revealedRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    scratching.current = true;
    lastPt.current = null;
    eraseAt(e.clientX, e.clientY);
  };

  const onPointerMove = (e) => {
    if (!scratching.current) return;
    e.preventDefault();
    eraseAt(e.clientX, e.clientY);
  };

  const onPointerUp = (e) => {
    if (!scratching.current) return;
    scratching.current = false;
    lastPt.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      ref={wrapRef}
      className={[
        'scratch-card',
        suitClass(card),
        active ? 'is-active' : '',
        cleared ? 'is-cleared' : '',
        ready ? 'is-ready' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={cleared ? `${rank} of ${suit}` : 'Scratch to reveal this card'}
    >
      <div className="scratch-face" aria-hidden={!cleared && !ready}>
        <span className="scratch-corner top-left">
          <span className="scratch-rank">{rank}</span>
          <span className="scratch-suit">{suit}</span>
        </span>
        <span className="scratch-pip">{suit}</span>
        <span className="scratch-corner bottom-right">
          <span className="scratch-rank">{rank}</span>
          <span className="scratch-suit">{suit}</span>
        </span>
      </div>

      {!cleared && (
        <canvas
          ref={canvasRef}
          className="scratch-foil"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      )}
    </div>
  );
}
