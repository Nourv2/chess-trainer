// The board as a story: frames shown one after the other, stepping through them, trying moves from any of them.

import { moveFacts, settledNet } from '../../analysis.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Show from '../../show.js';
import * as Teach from '../../teach.js';
import { destsOf, peek, position, syncBoard } from './board.js';
import { say, setShapes } from '../coach/log.js';
import { moveSound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, el, side } from '../core/util.js';
import { bestFactsOf } from '../game/live.js';
import { showStep } from '../game/replay.js';

// An explanation is shown, not written: a list of pictures is played on the board, each with one sentence
// under it (see show.js). The sentences also go into the conversation, as the record of what was shown.

const MARKS = {
  x: '<path d="M30 30 L70 70 M70 30 L30 70" stroke="#d9363e" stroke-width="12" stroke-linecap="round" fill="none" opacity=".92"/>',
  block: '<rect x="13" y="13" width="74" height="74" rx="12" fill="none" stroke="#e0a21c" stroke-width="9" stroke-dasharray="15 9" opacity=".95"/>',
};
const shapeOf = (s) => (s.mark ? { orig: s.orig, customSvg: { html: MARKS[s.mark] || MARKS.x } } : s);
const dwell = (f) => Math.round(Math.min(5200, Math.max(1500, 900 + 42 * f.text.length)) * app.demoPace);
export const liveGame = () => Boolean(app.mode === 'game' && app.game && !app.game.over);
// The position he is looking at: the picture on the board while one is shown, otherwise the real one.
export const shownPos = () => {
  if (app.demo) return { chess: new Chess(app.demo.frames[app.demo.i].fen), you: app.demo.you };
  const now = position();
  if (app.peekAt == null || app.mode !== 'game' || !app.game) return now;
  const c = new Chess(app.game.startFen); for (const s of app.game.chess.history().slice(0, app.peekAt)) c.move(s); // an earlier position he is looking back at
  return { ...now, chess: c };
};
export const legalLine = (fen, ucis) => {
  const c = new Chess(fen); const out = [];
  for (const u of ucis || []) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } out.push(u); }
  return out;
};
export const fenAfter = (fen, ucis) => { const c = new Chess(fen); for (const u of ucis) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return c.fen(); };
// The first n moves of a line, carried on while the next move is still a capture (at most `extra` more):
// a line that is shown never stops in the middle of a trade.
function settleLine(fen, ucis, n, extra = 4) {
  const c = new Chess(fen); const out = [];
  for (const u of ucis || []) {
    let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
    if (out.length >= n && (!m.captured || out.length >= n + extra)) break;
    out.push(u);
  }
  return out;
}
// The part of a line to show: as short as it can be while coming to the same material count as the whole line,
// so that what is said about a move and what is then shown on the board tell one story.
export function lineToShow(fen, pv, you) {
  const full = legalLine(fen, pv);
  const target = settledNet(fen, full, you);
  for (let n = 2; n <= Math.min(8, full.length); n++) {
    const cand = settleLine(fen, full, n);
    if (settledNet(fen, cand, you) === target) return cand;
  }
  return settleLine(fen, full, 8);
}
// Drops the quiet moves at the end of a line, keeping at least `min`: what is left ends on something happening.
export function trimQuiet(fen, ucis, min) {
  const c = new Chess(fen); const loud = [];
  for (const u of ucis) { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); loud.push(Boolean(m.captured || m.promotion || /[+#]/.test(m.san))); }
  let n = ucis.length;
  while (n > min && !loud[n - 1]) n -= 1;
  return ucis.slice(0, n);
}

// Plays frames on the board. opts: { title, tone, you, stay: the last picture stays until it is closed,
// sandbox: he may move the pieces himself from any picture, quiet: leave the conversation where it is }.
// Resolves true when the last picture has been reached, false when the show was closed before that.
export function tell(frames, opts = {}) {
  endTell(true);
  if (!frames || !frames.length) return Promise.resolve(false);
  app.talkRun = null;
  const box = say({ tone: opts.tone || 'info', title: opts.title || T('On the board') });
  box.classList.add('board-notes');
  let resolve;
  const done = new Promise((r) => { resolve = r; });
  const s = { frames: [...frames], i: -1, playing: true, timer: null, box, you: opts.you || position().you, sandbox: Boolean(opts.sandbox), stay: Boolean(opts.stay), quiet: Boolean(opts.quiet), resolve, told: 0, busy: false };
  // A tap on a sentence in the conversation brings its picture back.
  box.addEventListener('click', (e) => { const p = e.target.closest('p[data-f]'); if (p && app.demo === s) { s.playing = false; showFrame(Number(p.dataset.f)); } });
  app.demo = s;
  document.body.classList.add('telling');
  $('caption').hidden = false;
  showFrame(0);
  return done;
}

export function showFrame(i) {
  const s = app.demo;
  if (!s) return;
  clearTimeout(s.timer);
  const n = s.frames.length;
  const at = Math.max(0, Math.min(n - 1, i));
  const forward = at === s.i + 1;
  s.i = at;
  const f = s.frames[at];
  const c = new Chess(f.fen);
  const free = s.sandbox && !c.isGameOver();
  app.board.set({
    fen: f.fen, turnColor: side(c.turn()), check: c.isCheck(), lastMove: f.last || undefined,
    movable: { color: free ? side(c.turn()) : undefined, dests: free ? destsOf(c) : new Map() },
    premovable: { enabled: false },
  });
  app.board.cancelPremove();
  app.board.setAutoShapes(f.shapes.map(shapeOf));
  if (forward && f.move) moveSound({ san: f.move.san, promotion: f.move.promotion, captured: f.move.captured }, f.move.mine);
  $('caption').className = `caption ${f.tone || 'info'}`;
  $('cap-n').textContent = `${at + 1}/${n}`;
  $('cap-text').textContent = f.text;
  // the same words in the conversation, each sentence once
  while (s.told <= at) { const p = el('p', '', s.frames[s.told].text); p.dataset.f = String(s.told); s.box.append(p); s.told += 1; }
  for (const p of s.box.querySelectorAll('p[data-f]')) p.classList.toggle('now', Number(p.dataset.f) === at);
  if (!s.quiet && s.box === $('log').lastElementChild) { const now = s.box.querySelector('p.now'); if (now) now.scrollIntoView({ block: 'nearest' }); }
  if (at >= n - 1) {
    s.playing = false;
    s.resolve(true);
    // In a game that is still going, the real position comes back by itself.
    if (!s.stay) s.timer = setTimeout(() => { if (app.demo === s) endTell(); }, dwell(f) + Math.round(1200 * app.demoPace));
  } else if (s.playing) s.timer = setTimeout(() => { if (app.demo === s) showFrame(s.i + 1); }, dwell(f));
  refreshShow();
}

export function refreshShow() {
  const s = app.demo;
  if (!s) return;
  const end = s.i >= s.frames.length - 1;
  $('show-back').disabled = s.i <= 0;
  $('show-next').disabled = end;
  $('show-play-ic').setAttribute('d', s.playing ? 'M8 5v14M16 5v14' : end ? 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5' : 'M8 5v14l11-7z');
  $('show-play-label').textContent = s.playing ? T('Pause') : end ? T('Again') : T('Play');
  const c = new Chess(s.frames[s.i].fen);
  $('show-reply').classList.toggle('off', !s.sandbox || c.isGameOver());
  $('show-reply-label').textContent = c.turn() === s.you ? T('My best') : T('Their best');
  $('show-reply').disabled = s.busy;
}

// More pictures for a show that is already on: it plays on if it had reached its end.
export function addFrames(s, more) {
  if (app.demo !== s || !more || !more.length) return;
  const atEnd = s.i >= s.frames.length - 1;
  s.frames.push(...more);
  if (atEnd) { clearTimeout(s.timer); s.playing = true; s.timer = setTimeout(() => { if (app.demo === s) showFrame(s.i + 1); }, Math.round(1500 * app.demoPace)); }
  refreshShow();
}

// The show ends and the real position comes back (quiet: whoever called puts the board right).
export function endTell(quiet) {
  const s = app.demo;
  if (!s) return;
  app.demo = null;
  clearTimeout(s.timer);
  s.resolve(false);
  document.body.classList.remove('telling');
  $('caption').hidden = true;
  for (const p of s.box.querySelectorAll('p.now')) p.classList.remove('now');
  if (!quiet) { syncBoard(); setShapes(); }
}

// What followed the picture on the board is dropped: a new line starts from here.
function branch(s) {
  s.frames.length = s.i + 1;
  for (const p of s.box.querySelectorAll('p[data-f]')) if (Number(p.dataset.f) > s.i) p.remove();
  s.told = s.i + 1;
}

// He moved a piece himself while a line was being shown: his move is played from that picture.
export function tryMove(mv) {
  const s = app.demo;
  if (!s) return;
  const cur = s.frames[s.i];
  const f = moveFacts(cur.fen, mv);
  const frame = f && Show.plainMove(cur.fen, f.uci, s.you);
  if (!frame) { showFrame(s.i); return; }
  branch(s);
  s.frames.push(frame, ...(f.mate ? Show.mateFrames(f.fenAfter, s.you) : []));
  s.playing = Boolean(f.mate);
  showFrame(s.i + 1);
}

// The engine's move for whoever is to move in the picture on the board.
export async function bestReply() {
  const s = app.demo;
  if (!s || s.busy || !s.sandbox) return;
  const cur = s.frames[s.i];
  s.busy = true; s.playing = false;
  clearTimeout(s.timer);
  refreshShow();
  let best = null;
  try { best = (await app.engine.search(cur.fen, { movetime: 400 })).lines[0]; } catch { best = null; }
  s.busy = false;
  if (app.demo !== s) return;
  const frame = best && s.frames[s.i] === cur ? Show.plainMove(cur.fen, best.uci, s.you) : null;
  if (!frame) { refreshShow(); return; }
  branch(s);
  s.frames.push(frame, ...(frame.mate ? Show.mateFrames(frame.fen, s.you) : []));
  s.playing = Boolean(frame.mate);
  showFrame(s.i + 1);
}

// One of his moves in a game, shown: what it led to ('punish') or the better move with its reasons ('better').
export function showRec(rec, what) {
  const you = rec.fen.split(' ')[1];
  if (what === 'punish') {
    const line = Teach.punishLine(rec);
    if (!line) return false;
    tell(Show.lineFrames(rec.fen, line, you, { verdict: true }), { title: T`After ${rec.san}`, tone: 'bad', you, stay: !liveGame() });
    return true;
  }
  const bf = rec.best ? bestFactsOf(rec) : null;
  if (!bf) return false;
  const mateIn = rec.bestExtra ? rec.bestExtra.mateIn : 0;
  const idea = Teach.conceptOfMove(bf, rec.bestExtra || {});
  const line = (rec.bestLine && Teach.bestLine(rec.fen, rec.bestLine, mateIn, idea)) || [rec.best];
  tell(Show.lineFrames(rec.fen, line, you, { why: true, mateIn, verdict: line.length > 1 }), { title: rec.cls === 'best' ? T`After ${rec.san}` : T`Instead: ${rec.bestSan}`, tone: 'good', you, stay: !liveGame() });
  return true;
}

// What "show me" means for a move of his: the damage if there was any, else the better move.
export function rememberShow(rec, pending) {
  if (!app.game) return;
  app.lastShow = { g: app.game, ply: app.game.chess.history().length, run: () => showRec(rec, 'punish') || (!pending && showRec(rec, 'better')) };
}

export function renderMoves() {
  const box = $('moves');
  box.replaceChildren();
  const replay = app.mode === 'replay' && app.replay;
  if (!replay && !app.game) return;
  const hist = replay ? app.replay.detail.moves : app.game.chess.history();
  const startsBlack = (replay ? app.replay.detail.startFen : app.game.startFen).split(' ')[1] === 'b';
  const glyph = { inaccuracy: '?!', mistake: '?', blunder: '??', brilliant: '!!', great: '!' };
  const clsAt = (ply) => {
    if (!replay && app.game.free && !app.game.over) return undefined; // free play: no marks unless he asks
    const note = replay ? app.replay.detail.notes[ply] : [...app.game.records].reverse().find((r) => r.ply === ply && !r.guarded && !r.undone);
    if (!note) return undefined;
    return note.mark === 'brilliant' || note.mark === 'great' ? note.mark : note.cls;
  };
  hist.forEach((san, i) => {
    const ply = i + 1;
    const whiteMove = startsBlack ? i % 2 === 1 : i % 2 === 0;
    if (whiteMove || i === 0) box.append(el('span', 'n', `${Math.floor((i + (startsBlack ? 1 : 0)) / 2) + 1}.${whiteMove ? '' : '..'}`));
    const cls = clsAt(ply);
    const b = el('b', [glyph[cls] ? cls : '', (replay ? ply === app.replay.i : app.peekAt === ply) ? 'here' : ''].filter(Boolean).join(' '), san + (glyph[cls] || ''));
    if (replay) b.addEventListener('click', () => showStep(ply)); else b.addEventListener('click', () => peek(ply));
    box.append(b);
  });
  if (replay) {
    const here = box.querySelector('.here');
    if (here) { box.scrollLeft = Math.max(0, here.offsetLeft - box.offsetLeft - box.clientWidth / 2); box.scrollTop = Math.max(0, here.offsetTop - box.offsetTop - 20); }
  } else { box.scrollTop = box.scrollHeight; box.scrollLeft = box.scrollWidth; }
}
