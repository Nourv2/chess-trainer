// A lesson: the explanation with examples, then its exercises.

import { t as T } from '../../i18n.js';
import * as Path from '../../lessons.js';
import { Chess } from '../../lib.js';
import * as Show from '../../show.js';
import { setStatus, syncBoard } from '../board/board.js';
import { fenAfter, renderMoves, tell } from '../board/demo.js';
import { clearLog, lock, say, setShapes } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, side } from '../core/util.js';
import { oppLabel } from '../game/loop.js';
import { exitReplay } from '../game/replay.js';
import { nextStep, runNextStep } from './next-step.js';
import { judgeFrames, nextCard } from './review-answer.js';
import { setMode } from './review.js';
import { refreshChrome, showView } from '../router.js';

// The example of a lesson as pictures: our own with a sentence for each move, or a real game told by the coach.
function exampleFrames(l) {
  if (l.demo) {
    const c = new Chess(l.demo.fen); const you = c.turn();
    const frames = [{ fen: l.demo.fen, last: null, tone: 'info', text: l.demo.lead, shapes: [] }];
    l.demo.line.split(' ').forEach((san, i) => {
      const m = c.move(san); const mine = m.color === you;
      frames.push({ fen: c.fen(), last: [m.from, m.to], move: { san: m.san, promotion: m.promotion, captured: m.captured, mine }, tone: mine ? 'good' : 'info', text: l.demo.notes[i], shapes: [{ orig: m.from, dest: m.to, brush: mine ? 'green' : 'red' }] });
    });
    return { frames, you };
  }
  if (l.judge) {
    const card = Path.judgeCard(l, Path.judged(l)[0]);
    return { frames: judgeFrames(card), you: new Chess(card.fen).turn() };
  }
  const p = Path.exampleOf(l); const line = p.line.split(' '); const you = new Chess(p.fen).turn();
  const end = new Chess(fenAfter(p.fen, line));
  return { frames: Show.lineFrames(p.fen, line, you, { why: true, mateIn: end.isCheckmate() ? Math.ceil(line.length / 2) : 0, verdict: true }), you };
}

// again: a short look back at a lesson that was passed some days ago, with three positions and no example.
export function startLesson(l, again = false) {
  if (app.mode === 'replay') exitReplay();
  location.hash = 'play';
  showView('board');
  setMode('review');
  app.replay = null; app.opening = null;
  const { frames, you } = exampleFrames(l);
  const first = frames[0].fen;
  const r = { queue: [{ intro: true, lesson: null, fen: first }, ...Path.cards(l, app.data.profile, again)], i: 0, source: 'lesson', again, right: 0, note: '', lesson: l, chess: new Chess(frames[0].fen), you, done: true, attempts: 0, hintRung: 0, answer: null, card: { intro: true } };
  app.review = r;
  app.pinged = [];
  refreshChrome();
  clearLog();
  app.orientation = side(you);
  $('verdict').replaceChildren();
  $('top-name').textContent = T('Lesson');
  setStatus(l.title);
  setShapes([], []);
  syncBoard();
  const go = { label: T('Start the exercises'), fn: (b, row) => { lock(row); nextCard(); } };
  const watch = async () => {
    await tell(exampleFrames(l).frames, { title: T('An example'), tone: 'info', you, stay: true });
    if (app.review !== r || r.i !== 0) return;
    say({ lines: [l.ask], actions: [{ label: T('Show it again'), fn: watch }, { ...go, primary: true }] });
  };
  say({
    title: again ? T`Look back: ${l.title}` : l.title, lines: again ? [T`Three positions on something you learned before. Remember: ${l.spot}`] : [l.plain, T`How to spot it: ${l.spot}`],
    actions: again ? [{ ...go, primary: true }] : [{ label: T('Show me'), primary: true, fn: (b, row) => { lock(row); watch(); } }, go],
  });
}

export function finishLesson(r) {
  const l = r.lesson; const of = r.queue.length - 1;
  if (r.again) Path.recordAgain(app.data.profile, Path.entry(l.id), r.right, of); else Path.record(app.data.profile, Path.entry(l.id), r.right, of);
  app.store.save('profile');
  app.review = null;
  setMode('game');
  clearLog();
  setShapes([], []);
  if (app.game) { app.orientation = side(app.game.human); $('top-name').textContent = oppLabel(app.game); setStatus(app.game.over ? T('Game over') : T('Your move')); } else { $('top-name').textContent = T('Lesson'); setStatus(T`${r.right} of ${of}`); }
  syncBoard(); renderMoves(); refreshChrome();
  const good = of ? r.right / of >= (r.again ? 0.6 : Path.GOOD) : true;
  if (good) sound('right');
  const left = Path.EVERY - Path.sinceCheck(app.data.profile);
  const next = nextStep();
  document.body.classList.add('resulted'); // the result has the room to itself until he does something else
  say({
    tone: good ? 'good' : 'hint', title: good ? T`Lesson done: ${l.title}` : T`Not solid yet: ${l.title}`,
    lines: [T`${r.right} of ${of} right on your own, without a hint.`, good ? l.ask : r.again ? T('It has faded, so the whole lesson goes back on your path.') : T`${Math.ceil(of * Path.GOOD - 1e-9)} are needed. The lesson comes back after the next one or two${l.tasks ? '' : T(', with new positions')}.`,
      ...(good ? [T('It comes back in a few days, to make sure it stays.')] : []),
      ...(app.data.profile.level ? [left > 0 ? T`${left} more until your next check-up.` : T('Your check-up is ready: I go through everything you did and adjust what comes next.')] : [])],
    actions: [
      { label: T`Next: ${next.label}`, primary: true, fn: runNextStep },
      ...(good ? [] : [{ label: T('Do it again now'), fn: () => startLesson(l) }]),
      { label: T('Back to the lessons'), fn: () => { location.hash = 'learn'; } },
    ],
  });
}
