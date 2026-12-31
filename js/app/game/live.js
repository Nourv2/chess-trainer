// The unfinished game: saved after every move and taken up again later.

import { moveFacts } from '../../analysis.js';
import { BOTS } from '../../bots.js';
import { t as T } from '../../i18n.js';
import { renderMoves } from '../board/demo.js';
import { lock, say } from '../coach/log.js';
import { app } from '../core/state.js';
import { endGame } from './end.js';
import { botTurn, newGame, startHumanTurn } from './loop.js';
import { localRival } from './rival.js';
import { showView } from '../router.js';

// A move's verdict without the heavy analysis objects, small enough to store.
const compact = (r) => ({
  ply: r.ply, fen: r.fen, san: r.san, uci: r.uci, cls: r.cls, drop: Math.round(r.drop), winBefore: Math.round(r.winBefore),
  best: r.best, bestSan: r.bestSan, tag: r.tag || null, guarded: Boolean(r.guarded), undone: Boolean(r.undone),
  lines: r.diag ? [...r.diag.lines, r.diag.better].filter(Boolean) : null, rule: r.diag ? r.diag.rule : null,
  line: r.line || null, bestLine: r.bestLine || null, replyMate: r.replyMate || null,
  gap: r.gap == null ? null : Math.round(r.gap), ...(Number.isFinite(r.ms) ? { ms: Math.round(r.ms) } : {}), ...(r.mark ? { mark: r.mark } : {}),
});
const inflate = (c) => ({ ...c, reply: c.line ? c.line[1] || null : null, diag: c.lines ? { tag: c.tag, lines: c.lines, rule: c.rule, shapes: [], better: null, reply: null } : null, facts: null, bestFacts: null, bestExtra: {} });
export const factsOf = (r) => r.facts || (r.facts = moveFacts(r.fen, r.uci));
export const bestFactsOf = (r) => r.bestFacts || (r.bestFacts = moveFacts(r.fen, r.best));

export function liveState(g) {
  return {
    t: g.t0, moves: g.chess.history(), human: g.human, botIndex: g.botIndex, free: g.free, records: g.records.map(compact), counters: g.counters, peakWin: Math.round(g.peakWin),
    ...(g.rival ? { rival: g.rival.name } : {}),
    style: g.style, clock: g.clock ? { w: Math.round(g.clock.w), b: Math.round(g.clock.b), base: g.clock.base } : null,
  };
}

// Saved once per turn, so a game survives closing the page.
export function saveLive(g) {
  if (g.justResumed) { g.justResumed = false; return; }
  if (g.drill || g.mini || g.over || (g.rival && g.rival.kind !== 'local')) return;
  if (!g.chess.history().length) { app.store.deleteDoc('live'); return; }
  app.store.putDoc('live', liveState(g));
}
export const resumeAction = () => ({ label: T('Resume that game'), primary: true, fn: (b, row) => { if (row) lock(row); const x = app.leftGame; showView('board'); location.hash = 'play'; if (x) resumeGame(x, T('Game restored. It is the same position you left.')); } });
export const whoLeft = (x) => (x.rival ? x.rival : `${BOTS[x.botIndex].name} (${BOTS[x.botIndex].elo})`);
export const plyText = (n) => T`Moves played: ${Math.ceil(n / 2)}.`;

export function resumeGame(state, note) {
  app.leftGame = null;
  newGame({ botIndex: state.botIndex, color: state.human, free: state.free, hold: true, rival: state.rival ? localRival(state.rival) : null, style: state.style, clock: state.clock ? state.clock.base : 0 });
  const g = app.game;
  if (state.t) g.t0 = state.t;
  if (g.clock && state.clock) { g.clock.w = state.clock.w; g.clock.b = state.clock.b; }
  for (const san of state.moves) {
    const fenBefore = g.chess.fen();
    let m;
    try { m = g.chess.move(san); } catch { break; }
    if (m.color !== g.human) g.oppMoves.push({ fenBefore, uci: m.from + m.to + (m.promotion || '') });
  }
  g.records = (state.records || []).map(inflate);
  g.counters = { ...g.counters, ...(state.counters || {}) };
  g.peakWin = state.peakWin || 50;
  g.justResumed = true;
  if (g.oppMoves.length) g.oppMoves[g.oppMoves.length - 1].asked = true;
  renderMoves();
  say({ lines: [note] });
  if (g.chess.isGameOver()) { endGame(g); return; }
  if (g.chess.turn() === g.human) startHumanTurn(g); else botTurn(g);
}
