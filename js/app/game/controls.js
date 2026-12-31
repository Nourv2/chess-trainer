// The buttons during a game: hint, what changed, undo, resign, flip.

import { moveFacts } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { t as T } from '../../i18n.js';
import { endPeek, syncBoard } from '../board/board.js';
import { renderMoves } from '../board/demo.js';
import { drawDock, lock, say, setShapes } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, mateFor } from '../core/util.js';
import { renderClock } from './clock.js';
import { endGame } from './end.js';
import { hintBudget, startHumanTurn } from './loop.js';
import { reviewHint } from '../learn/review-answer.js';
import { openingHint } from '../openings/learn.js';

export async function onHint() {
  if (app.game && app.game.rival && !app.game.over) return; // no help against another person
  if (app.mode === 'review') { if (app.opening) openingHint(false); else reviewHint(); return; }
  const g = app.game;
  if (!g || g.over || g.busy || g.chess.turn() !== g.human) return;
  if (!g.free && g.hintRung === 0 && !g.nudged && Date.now() - g.turnStart < 5000) {
    g.nudged = true;
    say({ tone: 'hint', lines: [T('Give it twenty seconds first. What changed after their last move? Ask again if you are still stuck.')] });
    return;
  }
  if (!g.free && !g.drill && g.hintRung === 0 && g.counters.hints >= hintBudget()) {
    say({ tone: 'hint', lines: [T`That was your ${hintBudget()} hints for this training game. "What changed?" and pings are still free. Free play has unlimited hints.`] });
    return;
  }
  if (app.peekAt != null) { endPeek(); syncBoard(); renderMoves(); } // help is about the position that is his to play
  let pre;
  try { pre = await g.pre; } catch { return; }
  if (g !== app.game || g.busy || g.over || app.mode !== 'game' || pre.fen !== g.chess.fen() || !pre.lines.length) return;
  if (!g.ladder) {
    const best = moveFacts(pre.fen, pre.lines[0].uci);
    if (!best) return;
    g.ladder = Coach.hintLadder(best, { mateIn: mateFor(pre.lines[0].score) });
  }
  if (g.hintRung === 0) g.counters.hints += 1;
  const i = Math.min(g.hintRung, g.ladder.length - 1);
  const rung = g.ladder[i];
  if (rung.reveal && g.hintRung === i) g.counters.reveals += 1;
  say({ tone: 'hint', title: T`Hint ${i + 1} of ${g.ladder.length}`, lines: [rung.text], rule: rung.rule, shapes: rung.shapes });
  g.hintRung = i + 1;
}

export function onChanged() {
  if (app.game && app.game.rival && !app.game.over) return; // no help against another person
  const g = app.game;
  if (!g || app.mode !== 'game') return;
  if (app.asking) { say({ lines: [T('Answer my question first: tap the board, or press Skip.')] }); return; }
  const last = g.oppMoves[g.oppMoves.length - 1];
  if (!last) { say({ lines: [T('They have not moved yet. In the opening: centre pawn, knights, bishops, castle.')] }); return; }
  const facts = moveFacts(last.fenBefore, last.uci);
  if (!facts) return;
  const w = Coach.whatChanged(facts);
  const reveal = () => say({ tone: w.hasThreat ? 'bad' : w.hasChance ? 'good' : 'info', title: T`Their move: ${facts.san}`, lines: w.lines, rule: w.hasThreat ? w.rule : undefined, shapes: w.shapes });
  if (g.changedAsked || g.free) { reveal(); return; } // in free play the answer comes straight away
  g.changedAsked = true;
  say({ title: T`Their move: ${facts.san}`, lines: [w.question], shapes: [w.shapes[0]], aside: true, actions: [{ label: T('Show me'), primary: true, fn: (b) => { b.disabled = true; reveal(); } }] });
}

export function onUndo() {
  if (app.game && app.game.rival && !app.game.over) return; // no help against another person
  const g = app.game;
  if (!g || app.mode !== 'game' || g.busy || g.over || g.chess.turn() !== g.human) return;
  if (!g.free && !g.drill) {
    say({ lines: [T('No take-backs in a training game. In the early stages I still stop you before a blunder. Free play has take-backs.')] });
    return;
  }
  const yours = g.chess.history().length - (g.human === 'w' ? 0 : 1);
  if (yours < 2) return;
  g.chess.undo(); g.chess.undo();
  g.oppMoves.pop();
  const plies = g.chess.history().length;
  for (const r of g.records) if (r.ply > plies) r.undone = true;
  g.counters.takebacks += 1;
  $('verdict').replaceChildren();
  setShapes([], []);
  renderMoves();
  startHumanTurn(g);
}

export function onResign() {
  const g = app.game;
  if (!g || app.mode !== 'game' || g.over) return;
  const kept = app.dockRow; // what he was being asked before
  say({ tone: 'warn', title: T('Resign this game?'), lines: [T('Playing on from a bad position is good practice. Resign only if you want to move on.')], actions: [
    { label: T('Resign'), fn: (b, row) => { lock(row); endGame(g, g.rival && g.rival.kind === 'local' && g.chess.turn() !== g.human ? { theyResigned: true } : { resigned: true }); } },
    { label: T('Keep playing'), primary: true, fn: (b, row) => { lock(row); if (g.over) return; if (app.asking && kept) { app.dockRow = kept; drawDock(); } else if (g.guard) g.guard(); } },
  ] });
}

export function onFlip() {
  app.orientation = app.orientation === 'white' ? 'black' : 'white';
  syncBoard();
  renderClock();
  const bar = $('eval-bar'); if (bar) bar.dataset.flip = app.orientation === 'black' ? '1' : '0';
}
