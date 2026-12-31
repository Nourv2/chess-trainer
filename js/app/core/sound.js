// Sounds, made by the page itself with Web Audio. A browser that refuses audio costs the sound, nothing else.

import { app } from './state.js';

// Everything is made in the page, no recordings. All of it runs through one chain: a volume, a gentle limiter so that
// two sounds at once never crackle, and a short, quiet echo that puts the board in a room.
let out = null; let noise = null; let lastEnd = 0;
function chain() {
  if (out) return out;
  const t = app.audio.currentTime;
  noise = app.audio.createBuffer(1, Math.floor(app.audio.sampleRate * 0.3), app.audio.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const room = app.audio.createBuffer(2, Math.floor(app.audio.sampleRate * 0.34), app.audio.sampleRate);
  for (let c = 0; c < 2; c++) { const r = room.getChannelData(c); for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * (1 - i / r.length) ** 4; }
  const vol = app.audio.createGain(); vol.gain.setValueAtTime(1, t);
  const limit = app.audio.createWaveShaper(); const curve = new Float32Array(1025); // bends loud peaks over instead of cutting them off
  for (let i = 0; i < curve.length; i++) { const x = (i - 512) / 512 * 2; curve[i] = Math.tanh(x) * 0.9; }
  limit.curve = curve;
  const echo = app.audio.createConvolver(); echo.buffer = room;
  const warm = app.audio.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 2600;
  const wet = app.audio.createGain(); wet.gain.value = 0.16;
  vol.connect(limit); vol.connect(echo); echo.connect(warm); warm.connect(wet); wet.connect(limit); limit.connect(app.audio.destination);
  out = vol;
  return out;
}
const swell = (g, t, peak, up, len) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + up); g.gain.exponentialRampToValueAtTime(0.0001, t + len); };

// A wooden piece set down on a wooden board: the click of the contact, then the wood ringing at three pitches that
// die away at different speeds. No two are exactly alike, as with a real piece.
function knock(at, { body = 215, bright = 1, gain = 0.5, len = 0.09 } = {}) {
  gain *= 0.62;
  const t = app.audio.currentTime + 0.012 + at; // a breath ahead, so that the very start of the sound is never cut
  const vary = 1 + (Math.random() - 0.5) * 0.07;
  const src = app.audio.createBufferSource(); src.buffer = noise;
  const band = app.audio.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 1900 * bright * vary; band.Q.value = 0.8;
  const click = app.audio.createGain(); swell(click, t, gain * 0.55, 0.001, 0.028);
  src.connect(band); band.connect(click); click.connect(out);
  src.start(t, Math.random() * 0.2); src.stop(t + 0.05);
  for (const [ratio, level, life] of [[1, 0.9, 1], [2.42, 0.34, 0.6], [4.1, 0.14 * bright, 0.36]]) {
    const o = app.audio.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(body * ratio * vary * 1.06, t); o.frequency.exponentialRampToValueAtTime(body * ratio * vary, t + 0.02);
    const g = app.audio.createGain(); swell(g, t, gain * level, 0.002, len * life);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len * life + 0.02);
  }
}

// A soft bell for the coach's signals: the note and a quiet octave and twelfth above it that fade sooner.
function note(at, freq, len = 0.3, gain = 0.1) {
  const t = app.audio.currentTime + 0.012 + at; // a breath ahead, so that the very start of the sound is never cut
  for (const [ratio, level, life] of [[1, 1, 1], [2, 0.28, 0.55], [3, 0.1, 0.3]]) {
    const o = app.audio.createOscillator(); o.type = 'sine'; o.frequency.value = freq * ratio;
    const g = app.audio.createGain(); swell(g, t, 1.7 * gain * level, 0.006, len * life);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len * life + 0.02);
  }
}

const VOLUME = { quiet: 0.4, normal: 0.85, loud: 1.5 };
export const SOUNDS = {
  move: () => knock(0),
  theirs: () => knock(0, { body: 182, bright: 0.8, gain: 0.44 }),
  capture: () => { knock(0, { body: 250, bright: 1.5, gain: 0.5, len: 0.06 }); knock(0.05, { body: 172, gain: 0.52, len: 0.11 }); },
  castle: () => { knock(0); knock(0.12, { body: 188, bright: 0.9 }); },
  check: () => { knock(0, { bright: 1.2 }); note(0.03, 740, 0.26, 0.07); },
  promote: () => { knock(0); note(0.04, 587, 0.24, 0.07); note(0.12, 880, 0.36, 0.07); },
  right: () => { note(0, 659, 0.24, 0.09); note(0.085, 988, 0.42, 0.09); },
  wrong: () => { note(0, 233, 0.2, 0.13); note(0.1, 196, 0.28, 0.12); },
  start: () => { knock(0, { gain: 0.35 }); knock(0.09, { body: 188, gain: 0.3 }); },
  win: () => { note(0, 523, 0.3, 0.08); note(0.11, 659, 0.3, 0.08); note(0.22, 784, 0.34, 0.08); note(0.36, 1047, 0.8, 0.09); },
  loss: () => { note(0, 392, 0.34, 0.09); note(0.17, 330, 0.36, 0.08); note(0.34, 262, 0.7, 0.08); },
  draw: () => { note(0, 440, 0.34, 0.08); note(0.18, 440, 0.55, 0.07); },
  low: () => { note(0, 988, 0.12, 0.08); note(0.16, 988, 0.12, 0.08); },
};
export function sound(kind) {
  if (kind === 'right') glow('good'); else if (kind === 'wrong') glow('bad');
  if (!app.data || app.data.profile.settings.sound === false) return;
  // A finished drill also passes a step: one tune is enough.
  if (kind === 'win' || kind === 'loss' || kind === 'draw') lastEnd = Date.now(); else if (kind === 'right' && Date.now() - lastEnd < 900) return;
  try {
    app.audio = app.audio || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (app.audio.state !== 'running') app.audio.resume(); // 'suspended', or 'interrupted' after a phone call
    chain().gain.value = VOLUME[app.data.profile.settings.volume] || VOLUME.normal;
    if (SOUNDS[kind]) SOUNDS[kind]();
  } catch { /* no sound here */ }
}
// The edge of the board answers too, for a moment: green for right or won, red for wrong or lost.
export function glow(kind) {
  const w = document.querySelector('.board-wrap');
  if (!w) return;
  w.classList.remove('glow-good', 'glow-bad'); void w.offsetWidth;
  w.classList.add(`glow-${kind}`);
  setTimeout(() => w.classList.remove(`glow-${kind}`), 950);
}
// mine: whether the learner made the move (the opponent's plain move sounds a little lower).
export const moveSound = (m, mine = true) => sound(/[+#]/.test(m.san) ? 'check' : m.promotion ? 'promote' : m.captured ? 'capture'
  : (m.isKingsideCastle && (m.isKingsideCastle() || m.isQueensideCastle())) ? 'castle' : mine ? 'move' : 'theirs');
