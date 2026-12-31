// Short games with one goal, from an opening the learner has studied.

import { material, moveFacts, openingHabits } from '../../analysis.js';
import * as Coach from '../../coach.js';
import * as Course from '../../course.js';
import { L as W, t as T } from '../../i18n.js';
import * as Teach from '../../teach.js';
import { gameAsk, mountReplay, rememberGame } from '../coach/game-talk.js';
import { TALK_HINT, clearLog, lock, say } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { notesOf } from '../game/end.js';
import { newGame } from '../game/loop.js';
import { showStep } from '../game/replay.js';
import { coursePassed } from '../learn/course-run.js';
import { nextStep, runNextStep } from '../learn/next-step.js';
import { stageDone } from './page.js';
import { refreshChrome, showView } from '../router.js';

// Ten moves, one job. "safe": nothing left to be taken. An opening: come out of it developed, castled and
// with nothing lost, against an opponent who plays the book for as long as the game stays in it.
export function startMini(id) {
  const whole = Course.opening(id);
  const known = whole ? whole.lines.filter((l) => (Course.state(app.data.profile).openings[id] || {})[l.id]) : [];
  const op = whole ? { ...whole, lines: known.length ? known : Course.courseLines(whole).length ? Course.courseLines(whole) : whole.lines } : null;
  const c = Course.state(app.data.profile);
  c.turns = (c.turns || 0) + 1;
  location.hash = 'play'; showView('board');
  // In about half the runs the opponent leaves the book on their second, third or fourth move, as a casual player would.
  const leave = op && Math.random() < 0.55 ? 2 + Math.floor(Math.random() * 3) : 0;
  newGame({ botIndex: op ? Math.max(1, Math.min(6, app.data.profile.bot)) : 0, color: op ? op.side : c.turns % 2 ? 'w' : 'b', mini: { id, op, cap: 10, inBook: Boolean(op), leftAt: null, leave, broken: null } });
}

// Their move took the game out of the opening he is practising: say so, and say what still decides the move.
export function theyLeftBook(g, fenBefore, uci) {
  const mini = g.mini;
  if (!mini || !mini.op || !mini.inBook) return;
  const sans = g.chess.history();
  if (Course.inBook(mini.op, sans)) return;
  mini.inBook = false;
  const o = moveFacts(fenBefore, uci);
  if (!o) return;
  mini.theyLeft = { move: Math.ceil(sans.length / 2), san: o.san };
  const w = Coach.whatChanged(o);
  const known = Course.opening(mini.op.id).lines.find((l) => { const m = Course.lineMoves(l); return sans.every((x, i) => x === m[i]); });
  if (known) {
    const answer = Course.lineMoves(known)[sans.length];
    say({ tone: 'hint', title: T`A known reply you have not learned yet: ${o.san}`, lines: [w.hasThreat || w.hasChance ? w.lines[0] : T('It attacks nothing of yours.'), answer ? T`The answer is ${answer}. ${known.notes[sans.length]}` : '', T`It is the line "${known.title}" in this opening.`].filter(Boolean), shapes: w.shapes });
    return;
  }
  say({
    tone: 'hint', title: T`They left your line: ${o.san}`,
    lines: [w.hasThreat || w.hasChance ? w.lines[0] : T('It attacks nothing of yours.'), T('You have not learned this move, and you do not need to. Deal with a threat if there is one; otherwise your three rules decide: centre, develop, castle.'), ...Teach.planAdvice(g.chess.fen(), g.human).slice(0, 1)],
    shapes: w.shapes,
  });
}

// A short game is judged at the move where it goes wrong, not only at the end.
export function miniJudge(g, rec, stopped) {
  if (g.mini.broken || !rec.tag || !Coach.GIVEAWAYS.includes(rec.tag)) return;
  // The coach is about to stop the move and ask about it: it only counts against the run if he plays it anyway.
  if (stopped) { g.mini.pending = { ply: rec.ply, san: rec.san }; return; }
  g.mini.broken = { ply: rec.ply, san: rec.san };
  say({
    tone: 'bad', title: T`Move ${Math.ceil(rec.ply / 2)}, ${rec.san}: this run is no longer clean`,
    lines: rec.diag ? rec.diag.lines.slice(0, 2) : [], rule: rec.diag ? rec.diag.rule : undefined,
    actions: [{ label: T('Start the run again'), primary: true, fn: () => startMini(g.mini.id) }, { label: T('Play it out'), fn: (b, row) => lock(row) }],
  });
}

// Notes whether the learner's move stayed in the opening he is practising.
export function trackBook(g, sansBefore, san) {
  const mini = g.mini;
  if (!mini || !mini.op || !mini.inBook) return;
  const choices = Course.bookChoices(mini.op, sansBefore);
  if (!choices.length) { mini.inBook = false; return; }
  if (!choices.some((c) => c.san.replace(/[+#]/g, '') === san.replace(/[+#]/g, ''))) {
    mini.inBook = false;
    mini.leftAt = { move: Math.floor(sansBefore.length / 2) + 1, played: san, book: choices.map((c) => c.san) };
    say({ tone: 'hint', title: T`You left your line: ${san}`, lines: [T`The line plays ${choices.map((c) => c.san).join(' or ')} here. ${choices[0].note}`, T('Carry on from where you are: the three rules still decide the move.')] });
  }
}

export function endMini(g, result, how) {
  const you = g.human; const them = you === 'w' ? 'b' : 'w';
  const hist = g.chess.history({ verbose: true });
  const gave = g.records.filter((r) => !r.guarded && !r.undone && r.tag && Coach.GIVEAWAYS.includes(r.tag)); // moves that stayed on the board
  const lead = material(g.chess, you) - material(g.chess, them);
  const checks = [];
  if (g.mini.op) {
    const h = openingHabits(hist, you);
    const castled = hist.some((m) => m.color === you && (m.isKingsideCastle() || m.isQueensideCastle()));
    checks.push([h.minorsOutBy10 >= 3, T`${h.minorsOutBy10} of your 4 knights and bishops are developed${h.minorsOutBy10 >= 3 ? '' : T(' (3 needed)')}`]);
    checks.push([castled, castled ? T('Your king is castled') : T('Your king is not castled')]);
    checks.push([lead >= -1, lead >= -1 ? T('Nothing lost') : T`You are ${-lead} points of material down`]);
    checks.push([gave.length === 0, gave.length ? T`${gave.length} move${gave.length === 1 ? '' : 's'} left something to be taken` : T('No piece left to be taken')]);
  } else {
    checks.push([gave.length === 0, gave.length ? T`${gave.length} move${gave.length === 1 ? '' : 's'} left something to be taken` : T('Ten moves, and nothing left to be taken')]);
    checks.push([lead >= -1, lead >= -1 ? T('Nothing lost') : T`You are ${-lead} points of material down`]);
  }
  if (result === 'loss') checks.push([false, how]);
  const clean = checks.every((c) => c[0]);
  const before = Course.current(app.data.profile);
  if (clean) { Course.recordMini(app.data.profile, g.mini.id); if (g.mini.op) stageDone(); else app.store.save('profile'); }
  const n = Math.min(Course.state(app.data.profile).minis[g.mini.id] || 0, Course.MINI_NEED);
  const lines = checks.map(([ok, text]) => `${ok ? '\u2713' : '\u2717'} ${text}`);
  if (g.mini.op) lines.push(g.mini.leftAt ? T`You left your line on move ${g.mini.leftAt.move} with ${g.mini.leftAt.played}; the line plays ${g.mini.leftAt.book.join(' or ')}.` : g.mini.theyLeft ? T`They left the line on move ${g.mini.theyLeft.move} with ${g.mini.theyLeft.san}, and you carried on by the rules.` : T('You stayed in your line for as long as they did.'));
  if (g.mini.broken) lines.push(T`It went wrong on move ${Math.ceil(g.mini.broken.ply / 2)}, ${g.mini.broken.san}.`);
  if (g.counters.guardStops) lines.push(T`I stopped you ${W.times(g.counters.guardStops)} before a move that loses something, and ${gave.length ? T('not every one was taken back') : T('you took it back each time, so the run stays clean')}. The aim is a run where I never have to.`);
  lines.push(T`${n} of ${Course.MINI_NEED} clean runs.`);
  // The run is kept until the next game starts, so it can be stepped through and asked about.
  const kept = g.records.filter((r) => !r.guarded && !r.undone);
  const detail = { id: `mini-${Date.now()}`, t: Date.now(), bot: g.bot.elo, botName: g.bot.name, human: you, result, how, startFen: g.startFen, moves: g.chess.history(), notes: notesOf(g.records) };
  rememberGame({ id: detail.id }, detail, g.records, g);
  const brokenRec = g.mini.broken ? kept.find((r) => r.ply === g.mini.broken.ply && r.san === g.mini.broken.san) : null;
  lines.push(TALK_HINT);
  sound(clean ? 'right' : 'wrong');
  say({
    tone: clean ? 'good' : 'bad', title: clean ? T('Clean run') : T('Not clean yet'), lines,
    actions: [
      { label: T`Next: ${nextStep().label}`, primary: true, fn: runNextStep },
      { label: T('Run it again'), fn: () => startMini(g.mini.id) },
      ...(g.mini.op ? [{ label: T('Back to this opening'), fn: () => { location.hash = `opening-${g.mini.id}`; } }] : []),
      ...(brokenRec ? [{ label: T('Show me where it went wrong'), fn: () => gameAsk(T('Show me where it went wrong.'), { kind: 'rec', rec: brokenRec }) }] : []),
      { label: T('Step through it'), fn: () => { mountReplay(detail, null); clearLog(); showStep(0); } },
    ],
  });
  refreshChrome();
  coursePassed(before, lines.slice(0, checks.length));
}
