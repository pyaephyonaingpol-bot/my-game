/**
 * Lightweight Web Audio + haptic feedback for table FX.
 * No external assets — short synthesized cues that work offline.
 */

let audioCtx = null;
let muted = false;

try {
  muted = localStorage.getItem('skmMuted') === '1';
} catch {
  /* ignore */
}

function ctx() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('skmMuted', muted ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function toggleMuted() {
  setMuted(!muted);
  return muted;
}

/** Subtle mobile vibration patterns (no-ops on unsupported devices). */
export function haptic(kind = 'tap') {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  const patterns = {
    tap: 12,
    soft: 8,
    deal: [10, 30, 10],
    bet: [18, 40, 18],
    win: [20, 40, 20, 40, 35],
    lose: [40, 60, 80],
    slide: 6,
  };
  try {
    navigator.vibrate(patterns[kind] || patterns.tap);
  } catch {
    /* ignore */
  }
}

function tone({ freq = 440, dur = 0.08, type = 'sine', gain = 0.08, slideTo } = {}) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const t0 = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst({ dur = 0.06, gain = 0.05 } = {}) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource();
  const g = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  src.buffer = buf;
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start();
}

export const fx = {
  deal() {
    tone({ freq: 520, dur: 0.05, type: 'triangle', gain: 0.06 });
    tone({ freq: 780, dur: 0.04, type: 'sine', gain: 0.04, slideTo: 640 });
    haptic('deal');
  },
  slide() {
    noiseBurst({ dur: 0.07, gain: 0.035 });
    tone({ freq: 220, dur: 0.09, type: 'sawtooth', gain: 0.03, slideTo: 140 });
    haptic('slide');
  },
  reveal() {
    tone({ freq: 660, dur: 0.08, type: 'triangle', gain: 0.07 });
    tone({ freq: 990, dur: 0.1, type: 'sine', gain: 0.05 });
    haptic('soft');
  },
  bet() {
    tone({ freq: 340, dur: 0.05, type: 'square', gain: 0.04 });
    tone({ freq: 280, dur: 0.07, type: 'triangle', gain: 0.05, slideTo: 200 });
    haptic('bet');
  },
  win() {
    tone({ freq: 523, dur: 0.1, type: 'sine', gain: 0.07 });
    setTimeout(() => tone({ freq: 659, dur: 0.1, type: 'sine', gain: 0.07 }), 90);
    setTimeout(() => tone({ freq: 784, dur: 0.16, type: 'triangle', gain: 0.08 }), 180);
    haptic('win');
  },
  lose() {
    tone({ freq: 300, dur: 0.16, type: 'sawtooth', gain: 0.045, slideTo: 120 });
    haptic('lose');
  },
  tap() {
    tone({ freq: 480, dur: 0.03, type: 'sine', gain: 0.04 });
    haptic('tap');
  },
};

/** Unlock audio on first user gesture (required by browsers). */
export function unlockAudio() {
  const ac = ctx();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
