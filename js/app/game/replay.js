// Stepping through a saved game with the coach's remarks.

import { moveFacts, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { lang, t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Openings from '../../openings.js';
import { setStatus, syncBoard } from '../board/board.js';
import { renderMoves } from '../board/demo.js';
import { mountReplay } from '../coach/game-talk.js';
import { clearLog, say, sayMsg, setShapes } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, LOCALE, side } from '../core/util.js';
import { VERDICT } from './judge.js';
import { oppLabel } from './loop.js';
import { nextStep, runNextStep } from '../learn/next-step.js';
import { setMode } from '../learn/review.js';
import { showOpening } from '../openings/opening-name.js';
import { openReport } from '../pages/report.js';
import { offerGame, showView } from '../router.js';

export const RESULT = { win: T('a win'), loss: T('a loss'), draw: T('a draw') };

// A saved game, with its notes in the language in use.
export async function gameDoc(id) {
  const d = await app.store.getDoc(id);
  if (!d || !d.notes || !Array.isArray(d.moves) || !d.startFen || (d.lang || 'en') === lang) return d;
  const c = new Chess(d.startFen);
  try {
    d.moves.forEach((s, i) => { const n = d.notes[i + 1]; if (n && n.lines) d.notes[i + 1] = Coach.retell(n, c.fen()); c.move(s); });
  } catch { /* the rest stays as it was written */ }
  return d;
}

export async function openReplay(id, at = 0) {
  const detail = await gameDoc(id);
  location.hash = 'play';
  showView('board');
  if (!detail || !Array.isArray(detail.moves) || !detail.startFen) {
    say({ tone: 'bad', lines: [T('That game could not be loaded.')] });
    return;
  }
  app.replay = null;
  mountReplay(detail, null);
  clearLog();
  showStep(at);
}

// Puts the replay at a move: the board, the move list and the opening's name. Says nothing.
export function seek(i) {
  const { detail } = app.replay;
  const n = detail.moves.length;
  const chess = new Chess(detail.startFen);
  let fenBefore = detail.startFen; let last = null; let at = 0;
  for (; at < Math.max(0, Math.min(n, i)); at++) {
    const before = chess.fen();
    try { last = chess.move(detail.moves[at]); fenBefore = before; } catch { break; }
  }
  app.replay.i = at; app.replay.chess = chess;
  showOpening(Openings.nameOfGame(detail.startFen, detail.moves.slice(0, at)));
  setStatus(T`Move ${at} of ${n}`);
  setShapes([], []);
  syncBoard(); renderMoves();
  evalSoon(chess);
  return { last, fenBefore, at, n };
}

// The bar beside the board in a replay: how the position stands, from a short search once the stepping pauses.
let evalTimer = null; let evalFor = '';
function evalSoon(chess) {
  const fen = chess.fen();
  const bar = $('eval-bar');
  evalFor = fen;
  clearTimeout(evalTimer);
  const show = (white, text) => { bar.style.setProperty('--white', `${Math.max(3, Math.min(97, white))}%`); bar.dataset.flip = app.orientation === 'black' ? '1' : '0'; $('eval-text').textContent = text; bar.hidden = false; };
  if (chess.isCheckmate()) { show(chess.turn() === 'w' ? 0 : 100, '#'); return; }
  if (chess.isDraw() || chess.isStalemate()) { show(50, '='); return; }
  evalTimer = setTimeout(async () => {
    let res;
    try { res = await app.engine.search(fen, { movetime: 140 }); } catch { return; }
    if (evalFor !== fen || app.mode !== 'replay') return;
    const sc = res && res.lines && res.lines[0] ? res.lines[0].score : null;
    if (!sc) return;
    const turn = fen.split(' ')[1] === 'w' ? 1 : -1;
    if (sc.mate != null) { const forWhite = sc.mate * turn > 0; show(forWhite ? 100 : 0, `M${Math.abs(sc.mate)}`); return; }
    const cp = sc.cp * turn;
    show(winPct(cp), `${cp >= 0 ? '+' : '\u2212'}${(Math.abs(cp) / 100).toFixed(1)}`);
  }, 170);
}

// A step taken by hand: the note on that move replaces the note on the last one; a conversation above it stays.
export function showStep(i) {
  if (!app.replay) return;
  app.talkRun = null;
  const { detail } = app.replay;
  const { last, fenBefore, at, n } = seek(i);
  for (const old of document.querySelectorAll('#log .msg.replay-step')) old.remove();
  const say = (o) => { const box = sayMsg(o); box.classList.add('replay-step'); return box; };
  if (!last) {
    say({ title: T`${new Date(detail.t).toLocaleDateString(LOCALE)}: ${RESULT[detail.result] || T('a game')} against ${detail.botName || T('a bot')}`, lines: [detail.how, T('Step through with Next and Back, or the arrow keys on a keyboard.')] });
    return;
  }
  const number = `${fenBefore.split(' ')[5]}${last.color === 'w' ? '.' : '...'}`;
  const facts = moveFacts(fenBefore, last.san);
  if (last.color !== app.replay.human) {
    const w = facts ? Coach.whatChanged(facts) : null;
    say({ tone: w && w.hasThreat ? 'bad' : w && w.hasChance ? 'good' : 'info', title: T`${number} ${last.san}: their move`, lines: w ? w.lines : [], shapes: w ? w.shapes : [] });
  } else {
    const note = detail.notes[at] || {};
    const label = note.cls ? VERDICT[note.cls].toLowerCase() : T('your move');
    if (note.lines) {
      const best = note.best ? moveFacts(fenBefore, note.best) : null;
      say({
        tone: 'bad', title: `${number} ${last.san}: ${label}${note.tag ? `, ${Coach.TAG_LABEL[note.tag].toLowerCase()}` : ''}`, lines: note.lines, rule: note.rule,
        shapes: [{ orig: last.from, dest: last.to, brush: 'red' }, ...(best ? [{ orig: best.from, dest: best.to, brush: 'green' }] : [])],
      });
    } else if (note.cls === 'inaccuracy' && note.best) {
      const best = moveFacts(fenBefore, note.best);
      const why = best ? Coach.explainGood(best) : { lines: [], shapes: [] };
      say({ tone: 'hint', title: T`${number} ${last.san}: a small slip`, lines: [T`${note.best} was a little better.`, ...why.lines], rule: why.rule, shapes: why.shapes });
    } else {
      const why = facts ? Coach.explainGood(facts) : { lines: [], shapes: [] };
      const named = note.mark === 'brilliant' ? T('brilliant move, a sacrifice that works') : note.mark === 'great' ? T('great move, the only good one here') : label;
      say({ tone: note.cls ? 'good' : 'info', title: `${number} ${last.san}: ${named}`, lines: note.mark === 'brilliant' ? [] : why.lines, rule: note.cls && !note.mark ? why.rule : undefined, shapes: why.shapes });
    }
    if (note.mark === 'missed' && note.best) say({ tone: 'hint', lines: [T`A brilliant move was here: ${note.best}. Tap Brilliant moves and I will play it.`] });
  }
  if (at === n) say({ lines: [T`End of the game. ${detail.how}`] });
}

export function exitReplay() {
  app.replay = null;
  setMode('game');
  clearLog();
  $('verdict').replaceChildren();
  setShapes([], []);
  if (app.game) {
    app.orientation = side(app.game.human);
    $('top-name').textContent = oppLabel(app.game);
    setStatus(app.game.over ? T('Game over') : app.game.chess.turn() === app.game.human ? T('Your move') : T`${app.game.bot.name} is thinking`);
  } else {
    $('top-name').textContent = T('Opponent');
    setStatus('');
  }
  syncBoard(); renderMoves();
  if (!app.game && !app.reportIds) { offerGame(); return; }
  say({ title: T('Back to play'), lines: [app.game && !app.game.over ? T('Your game is where you left it.') : ''], actions: [{ label: T`Next: ${nextStep().label}`, primary: true, fn: runNextStep }, ...(app.reportIds ? [{ label: T('Back to the report'), fn: () => openReport(app.reportIds) }] : [])] });
  gameAgain();
}
export function gameAgain() {
  if (app.afterwards && app.mode === 'game') { const o = app.afterwards; app.afterwards = null; say(o); return; }
  if (!app.game || app.mode !== 'game') return;
  if (app.game.over) { if (app.game.outcome) { say(app.game.outcome); app.game.outcome = null; } return; }
  if (app.game.guard) { setStatus(T('Paused')); app.game.guard(); }
}
