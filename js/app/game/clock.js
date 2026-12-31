// The chess clock.

import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $ } from '../core/util.js';
import { endGame } from './end.js';

export const clockText = (ms) => {
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000); const sec = Math.floor((t % 60000) / 1000);
  return t < 10000 ? `0:0${(t / 1000).toFixed(1)}` : `${m}:${String(sec).padStart(2, '0')}`;
};

export function renderClock() {
  const g = app.game;
  const on = Boolean(g && g.clock && app.mode === 'game');
  for (const [id, color] of [['top-clock', app.orientation === 'white' ? 'b' : 'w'], ['bottom-clock', app.orientation === 'white' ? 'w' : 'b']]) {
    const box = $(id);
    box.hidden = !on;
    if (!on) continue;
    box.textContent = clockText(g.clock[color]);
    box.classList.toggle('running', !g.over && runningSide(g) === color);
    box.classList.toggle('low', g.clock[color] < 20000);
  }
}

// Whose time is running right now, or null. It stops whenever the coach has the floor,
// while a line is being shown, and when the board is not on screen.
function runningSide(g) {
  if (!g || g.over || g.paused || app.asking || app.demo) return null;
  if (app.mode !== 'game' || $('view-board').hidden || document.hidden || !$('modal').hidden || !$('import-modal').hidden) return null;
  if (!g.chess.history().length && g.chess.turn() === g.human) return null; // it starts with the first move
  const turn = g.chess.turn();
  if (turn === g.human) return g.busy ? null : turn;
  return g.thinking ? turn : null;
}

export function tickClock() {
  const g = app.game;
  if (!g) return;
  const now = Date.now();
  // How long he has been thinking about this move, clock or no clock, by the same rules.
  const since = g.tick ? Math.min(1000, now - g.tick) : 0;
  g.tick = now;
  if (runningSide(g) === g.human) g.turnMs = (g.turnMs || 0) + since;
  if (!g.clock) return;
  const dt = g.clock.last ? Math.min(1000, now - g.clock.last) : 0;
  g.clock.last = now;
  const sideNow = runningSide(g);
  if (sideNow) {
    g.clock[sideNow] -= dt;
    if (sideNow === g.human && !g.clock.warned && g.clock[sideNow] < 30000) { g.clock.warned = true; sound('low'); }
    if (g.clock[sideNow] <= 0) { g.clock[sideNow] = 0; renderClock(); endGame(g, { flag: sideNow }); return; }
  }
  renderClock();
}
