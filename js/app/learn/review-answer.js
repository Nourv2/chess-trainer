// Answers in an exercise: questions of judgement, hints, the solution, scoring and moving on.

import { NAME, moveFacts } from '../../analysis.js';
import * as Coach from '../../coach.js';
import * as Course from '../../course.js';
import { L as W, t as T } from '../../i18n.js';
import * as Keep from '../../keep.js';
import { Chess } from '../../lib.js';
import * as Plan from '../../plan.js';
import { THEMES } from '../../puzzles.js';
import * as Show from '../../show.js';
import * as Teach from '../../teach.js';
import { setStatus, syncBoard } from '../board/board.js';
import { renderMoves, tell } from '../board/demo.js';
import { boardQuestion, cancelAsk } from '../board/questions.js';
import { clearDock, clearLog, lock, say, setShapes } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, mateFor, side } from '../core/util.js';
import { resumeAction } from '../game/live.js';
import { oppLabel } from '../game/loop.js';
import { gameAgain } from '../game/replay.js';
import { arenaNext, arenaScore, bankRush, rushMiss } from './arena-run.js';
import { coursePassed, stepsPassed } from './course-run.js';
import { dailyDone, dailyOver, dailyRest } from './daily.js';
import { famousFound, famousPlay, famousRun } from './famous.js';
import { finishLesson } from './lesson.js';
import { nextStep, runNextStep } from './next-step.js';
import { answerActions, keepAnswer, lessonAfter, lessonReveal, loadCard, scored, setMode, showWhy, threatLine } from './review.js';
import { noteDay } from '../pages/home.js';
import { refreshChrome } from '../router.js';

// The question's answer as pictures: the move, what the other side does with it, and what is left.
export function judgeFrames(card) {
  const c = new Chess(card.fen); const you = c.turn();
  if (card.ask === 'tap') {
    const shapes = card.shapes || card.answers.map((sq) => ({ orig: sq, brush: 'red' }));
    return [{ fen: card.fen, last: card.last ? [card.last.slice(0, 2), card.last.slice(2, 4)] : null, tone: 'info', text: tapWhy(card).join(' '), shapes }];
  }
  if (card.ask === 'say') return [{ fen: card.fen, last: null, tone: 'info', text: card.why, shapes: card.shapes || [] }];
  const f = moveFacts(card.fen, card.mv);
  const start = { fen: card.fen, last: null, tone: 'info', text: T`The question is about ${f.san}.`, shapes: [{ orig: f.from, dest: f.to, brush: 'blue' }] };
  const line = card.ask === 'trade' ? [card.mv, ...Coach.takesOn(f)] : card.ok ? [card.mv] : [card.mv, ...card.line.split(' ')];
  const frames = [start, ...Show.lineFrames(card.fen, line, you, { verdict: line.length > 1 })];
  frames[frames.length - 1] = { ...frames[frames.length - 1], text: `${frames[frames.length - 1].text} ${judgeWhy(card)[0]}` };
  return frames;
}

// Why the answer is what it is, in the coach's words and from the facts on the board.
function judgeWhy(card) {
  const f = moveFacts(card.fen, card.mv);
  if (card.ask === 'trade') return Coach.tradeWhy(f);
  if (card.ok) return Coach.safeWhy(f);
  const line = card.line.split(' ');
  return Coach.diagnose(f, { reply: line[0], replyMate: card.mate || null, line: [card.mv, ...line] }).lines;
}

function tapWhy(card) {
  if (card.why) return [card.why];
  const c = new Chess(card.fen);
  const by = card.last ? c.get(card.last.slice(2, 4)) : null;
  const direct = by && c.attackers(card.answers[0], by.color).includes(card.last.slice(2, 4));
  const p = W.yours({ type: c.get(card.answers[0]).type, square: card.answers[0] });
  return [direct ? T`Their ${NAME[by.type]} on ${card.last.slice(2, 4)} attacks ${p}.` : T`The move opened a line, and now ${p} is under attack.`, T('After every move of theirs, ask this before you look for your own move.')];
}

export async function askCard(r, card, title) {
  r.done = true; // the board only shows; the answer is a tap or a button
  r.asked = {}; // a question is open: the buttons for a hint and for stopping stay
  syncBoard();
  const here = () => r === app.review && r.card === card;
  const f = card.mv ? moveFacts(card.fen, card.mv) : null;
  const finish = (ok) => {
    if (!here() || !r.asked) return;
    r.asked = null;
    cancelAsk();
    finishCard(ok && !r.hintRung);
    if (r.lesson.skill) { Teach.recordSkill(app.data.profile, r.lesson.skill, Boolean(ok && !r.hintRung)); app.store.save('profile'); }
    const lines = card.ask === 'tap' ? tapWhy(card) : card.ask === 'say' ? [card.why] : judgeWhy(card);
    const shapes = card.ask === 'tap' ? card.answers.map((sq) => ({ orig: sq, brush: ok ? 'green' : 'red' })) : f ? [{ orig: f.from, dest: f.to, brush: card.ask === 'trade' ? 'blue' : card.ok ? 'green' : 'red' }] : card.shapes || [];
    say({ tone: ok ? 'good' : 'hint', title: ok ? T('Exactly') : card.verdict || T('Not this time'), lines, shapes,
      actions: [...(card.ask === 'say' || card.ask === 'tap' ? [] : [{ label: T('Show me on the board'), fn: () => { tell(judgeFrames(card), { title: T('What happens'), you: r.you, stay: true, sandbox: true }); } }]), nextAction()] });
  };
  r.asked = {
    hint: () => { if (!here()) return; r.hintRung = 1; say({ tone: 'hint', title: T('Hint'), lines: [card.hint || r.lesson.spot] }); },
    reveal: () => finish(false),
  };
  if (card.ask === 'tap') {
    if (card.last) app.board.set({ lastMove: [card.last.slice(0, 2), card.last.slice(2, 4)] });
    const got = await boardQuestion({ title, lines: [card.prompt], answers: card.answers, nudge: card.hint || r.lesson.spot, skipLabel: T('Show answer') });
    if (here() && r.asked) finish(got.ok && got.first);
    return;
  }
  if (f) setShapes([{ orig: f.from, dest: f.to, brush: 'blue' }], []);
  const pick = (value) => (b, row) => { if (!r.asked) return; lock(row); const ok = value === card.right; sound(ok ? 'right' : 'wrong'); finish(ok); };
  say({ tone: 'quiz', title, lines: [f ? T`${card.prompt} The move: ${f.san}.` : card.prompt], shapes: f ? [{ orig: f.from, dest: f.to, brush: 'blue' }] : card.shapes || [], actions: card.options.map((o) => ({ label: o.text, fn: pick(o.value) })) });
}

// A position of a lesson where the lesson itself says which moves do what it asks for.
export function onTaskMove(r, card, facts, mv) {
  if (card.only.includes(facts.uci)) {
    r.done = true;
    r.chess.move(mv);
    syncBoard();
    keepAnswer(r, card.fen, facts.uci, [facts.uci], 0);
    finishCard(r.attempts === 0 && r.hintRung < 1);
    sound('right');
    say({ tone: 'good', title: `${r.attempts ? T('That is it') : T('Exactly')}: ${facts.san}`, lines: [card.why], shapes: [{ orig: facts.from, dest: facts.to, brush: 'green' }], actions: [nextAction()] });
    return;
  }
  r.attempts += 1;
  sound('wrong');
  syncBoard();
  const lines = [facts.stalemate ? T('That is stalemate: their king has no move and is not in check. A draw.') : card.miss || T('That is not what this exercise asks for.')];
  if (r.attempts >= 3) { say({ tone: 'bad', title: T`Not ${facts.san}`, lines }); showTask(r, card); return; }
  say({ tone: 'bad', title: T`Not ${facts.san}`, lines: [...lines, r.attempts === 2 ? card.hint : T('Try again.')] });
}
function showTask(r, card) {
  if (r.done) return;
  r.done = true;
  finishCard(false);
  const f = moveFacts(card.fen, card.only[0]);
  r.chess.move({ from: f.from, to: f.to, promotion: f.promotion });
  syncBoard();
  say({ tone: 'hint', title: T`Answer: ${f.san}`, lines: [card.why], shapes: [{ orig: f.from, dest: f.to, brush: 'green' }], actions: [nextAction()] });
}

export async function reviewHint() {
  const r = app.review;
  if (r && r.asked) { r.asked.hint(); return; }
  if (!r || r.done) return;
  if (r.card.only) {
    if (r.hintRung) { showTask(r, r.card); return; }
    r.hintRung = 1;
    say({ tone: 'hint', title: T('Hint'), lines: [r.card.hint] });
    return;
  }
  const { card } = r;
  let pre;
  try { pre = await r.pre; } catch { return; }
  if (r !== app.review || r.card !== card || r.done || !pre.lines.length) return;
  if (!r.ladder) {
    const best = moveFacts(pre.fen, pre.lines[0].uci);
    if (!best) return;
    r.ladder = Coach.hintLadder(best, { mateIn: mateFor(pre.lines[0].score) });
  }
  const i = Math.min(r.hintRung, r.ladder.length - 1);
  const rung = r.ladder[i];
  say({ tone: 'hint', title: T`Hint ${i + 1} of ${r.ladder.length}`, lines: [rung.text], rule: rung.rule, shapes: rung.shapes });
  r.hintRung = i + 1;
  if (rung.reveal) {
    r.done = true;
    keepAnswer(r, pre.fen, pre.lines[0].uci, pre.lines[0].pv, mateFor(pre.lines[0].score));
    syncBoard();
    if (r.card.lesson) { lessonAfter(r, r.card, [{ label: T('Show me why'), fn: () => { showWhy(); } }]); return; }
    finishCard(false);
    say({ lines: [T('You will see this one again soon, to solve it without help.')], actions: [...answerActions(r), nextAction()] });
  }
}

export async function revealAnswer() {
  const r = app.review;
  if (r && r.asked) { r.asked.reveal(); return; }
  if (!r || r.done) return;
  if (r.card.lesson) { lessonReveal(r, r.card); return; }
  if (r.card.only) { showTask(r, r.card); return; }
  const { card } = r;
  let pre;
  try { pre = await r.pre; } catch { return; }
  if (r !== app.review || r.card !== card || r.done || !pre.lines.length) return;
  r.done = true;
  const best = moveFacts(pre.fen, pre.lines[0].uci);
  const mateIn = mateFor(pre.lines[0].score);
  const why = Coach.explainGood(best, { mateIn });
  const concept = Teach.conceptOfMove(best, { mateIn });
  keepAnswer(r, pre.fen, best.uci, pre.lines[0].pv, mateIn);
  finishCard(false);
  syncBoard();
  say({
    tone: 'hint', title: T`Answer: ${best.san}`, lines: r.card.threat ? [threatLine(r.card), ...why.lines.slice(0, 2)] : why.lines, rule: why.rule, shapes: why.shapes,
    spot: r.landed ? Teach.CONCEPTS.safety.spot : concept ? Teach.CONCEPTS[concept].spot : undefined, concept: concept || undefined, explain: true,
    actions: [...answerActions(r, true), nextAction()],
  });
  showWhy(); // the answer is played on the board: the words above are the caption
}

export const ofPuzzles = (r) => ['puzzles', 'rated', 'rush', 'again', 'famous'].includes(r.source); // sets that live under the Puzzles tab

// Left after a wrong try or a hint: that try counts, as the page says it does.
export function missedCard(r) {
  if (r && r === app.review && !r.done && !r.asked && r.card && !r.card.arena && r.source !== 'famous' && (r.attempts || r.hintRung)) finishCard(false);
}
// A position he missed comes back at the end of the same set, once the others have pushed it out of his mind.
function comeBack(r) {
  const c = r.card;
  if (c.again || r.i + 1 >= r.queue.length || r.queue.filter((x) => x.again).length >= 3) return;
  r.queue.push({ ...c, again: true, orig: c });
}

export function finishCard(correct) {
  noteDay();
  if (app.review.card.lesson) return; // the lesson's example is not scored
  if (!correct) comeBack(app.review);
  const was = app.review.card;
  if (was.again) { if (correct && was.orig.due) { was.orig.due = Date.now() + 86400000; app.store.save('deck'); } return; } // found after all: the next look is tomorrow
  if (was.mix) { if (was.old) Keep.note(app.data.profile, 1, correct ? 1 : 0); app.store.save('profile'); return; }
  if (correct) app.review.right += 1;
  if (app.review.source === 'lesson') {
    app.review.did = (app.review.did || 0) + 1;
    // A position missed in a lesson joins his own mistakes, so it comes back over the next days.
    if (!correct && !app.review.card.only && !app.review.card.ask) { try { const m = new Chess(app.review.card.fen).move({ from: app.review.card.best.slice(0, 2), to: app.review.card.best.slice(2, 4), promotion: app.review.card.best[4] }); Plan.addCards(app.data.deck.cards, [Plan.newCard({ fen: app.review.card.fen, played: null, best: app.review.card.best, bestSan: m.san, tag: 'missed_tactic' })]); app.store.save('deck'); } catch { /* the lesson itself comes back */ } }
    Plan.today(app.data.profile).puzzles += 1;
    app.store.save('profile');
    return;
  }
  if (app.review.source === 'puzzles') {
    const tally = app.data.profile.puzzles || (app.data.profile.puzzles = {});
    const was = tally[app.review.card.id] || [0, 0];
    const day = Plan.today(app.data.profile).d;
    const repeat = was[2] === day; // already seen today: solving it again from memory proves nothing
    tally[app.review.card.id] = [was[0] + 1, was[1] + (correct ? 1 : 0), day];
    if (app.review.card.tag && !repeat) { const before = Course.current(app.data.profile); const had = stepsPassed(); Course.recordTheme(app.data.profile, app.review.card.tag, correct); coursePassed(before, [], had); }
    if (repeat) app.review.repeats = (app.review.repeats || 0) + 1;
    if (app.review.warm && app.review.card.tag) { if (((Course.state(app.data.profile).review[app.review.card.tag] || {}).n ?? -1) >= 0) Keep.note(app.data.profile, 1, correct ? 1 : 0); Course.recordWarm(app.data.profile, app.review.card.tag, correct); if (!correct) app.review.missed = [...(app.review.missed || []), THEMES[app.review.card.tag].title.toLowerCase()]; }
    Plan.today(app.data.profile).puzzles += 1;
    Plan.maybeAdvance(app.data);
    app.store.save('profile');
    refreshChrome();
    return;
  }
  if (app.review.source !== 'deck') return;
  if (app.review.card.step >= 0) Keep.note(app.data.profile, 1, correct ? 1 : 0);
  Plan.schedule(app.review.card, correct);
  app.data.profile.reviews.seen += 1;
  if (correct) app.data.profile.reviews.right += 1;
  Plan.maybeAdvance(app.data);
  app.store.save('deck', 'profile');
  refreshChrome();
}

export function nextAction() {
  const last = app.review.i + 1 >= app.review.queue.length;
  return { label: last ? T('Done') : T('Next position'), primary: true, fn: (b, row) => { lock(row); nextCard(); } };
}

export function nextCard() {
  if (!app.review) return;
  if (app.review.source === 'famous') {
    if (app.review.over || !app.review.game) return;
    if (app.review.asked) { famousFound(app.review, false); return; }
    clearDock();
    if (app.review.timer) { clearTimeout(app.review.timer); app.review.timer = null; famousPlay(app.review); }
    famousRun(app.review); return;
  }
  if (['rated', 'rush', 'again'].includes(app.review.source)) {
    // Nothing to skip while the puzzles load, before the puzzle is on the board, during their reply, or after the run.
    if (!app.review.card.arena || app.review.ended || app.review.at === 0 || (app.review.asked && app.review.done)) return;
    if (app.review.source === 'rush') { if (app.review.asked) rushMiss(app.review); return; }
    if (app.review.asked) arenaScore(app.review, false);
    arenaNext(app.review); return;
  }
  app.review.i += 1;
  if (app.review.i < app.review.queue.length) { loadCard(); return; }
  if (app.review.source === 'lesson') { finishLesson(app.review); return; }
  exitReview(true);
}

export function exitReview(finished) {
  missedCard(app.review);
  const was = app.review;
  bankRush(was);
  document.body.classList.remove('rushing'); $('rush-panel').hidden = true;
  if (app.opening && app.opening.warm) { Course.state(app.data.profile).warm.line = true; app.store.save('profile'); } // stopped: not asked again today
  const over = finished && was ? dailyDone('set') : false; if (!finished) dailyRest();
  app.review = null; app.opening = null;
  setMode('game');
  location.hash = 'play';
  clearLog();
  $('verdict').replaceChildren();
  setShapes([], []);
  if (app.game) {
    app.orientation = side(app.game.human);
    $('top-name').textContent = oppLabel(app.game);
    setStatus(app.game.over ? T('Game over') : app.game.chess.turn() === app.game.human ? T('Your move') : T`${app.game.bot.name} is thinking`);
  } else {
    $('top-name').textContent = was ? T('Puzzles') : T('No game yet');
    setStatus(finished && was ? T`${was.right} of ${was.queue.filter(scored).length}` : '');
  }
  syncBoard(); renderMoves();
  const playing = app.game && !app.game.over;
  const puzzles = was && was.source === 'puzzles';
  const lines = [];
  if (was && was.passed) lines.push(T`Step passed: ${was.passed}.`);
  if (finished && was) lines.push(T`${was.right} of ${was.queue.filter(scored).length} solved first try.`);
  if (finished && puzzles && !was.warm && !was.passed) {
    // Where the step he is on stands now, and how far the pass mark is.
    const step = Course.current(app.data.profile);
    const mine = step && step.type === 'theme' && was.queue.some((c) => c.tag === step.ref && !c.mixed) ? Course.standing(step, app.data.profile) : null;
    if (mine) lines.push(T`Step ${Course.numberOf(step)}, ${step.title}: ${mine.text}. The pass mark is ${Course.THEME_NEED} of your last ${Course.THEME_SPAN}${mine.more ? T`: ${mine.more} more right first try in a row would do it` : ''}.`);
    if (was.repeats) lines.push(was.repeats === 1 ? T('1 of these you had already seen today, so it does not count towards the step.') : T`${was.repeats} of these you had already seen today, so they do not count towards the step.`);
  }
  if (was && was.warm) {
    Course.state(app.data.profile).warm.puzzles = true; // done for today, finished or not
    app.store.save('profile');
    lines.push(was.missed && was.missed.length ? T`Not solid any more: ${[...new Set(was.missed)].join(', ')}. ${was.missed.length === 1 ? T('It comes') : T('They come')} back tomorrow.` : finished ? T('Everything you were asked is still there. Each idea now waits longer before it comes back.') : '');
  }
  if (finished && was && was.source === 'deck') lines.push(T('Those positions come back on a schedule: tomorrow, then 3, 7, 16 and 35 days apart while you keep getting them right.'));
  if (over) lines.push(dailyOver());
  if (playing) lines.push(T('Your game is where you left it.'));
  say({
    tone: was && was.passed ? 'good' : 'info',
    title: was && was.warm ? T('Warm-up done') : finished ? (puzzles ? T('Puzzle set done') : T('Review done')) : T('Back to play'),
    lines,
    actions: [
      { label: T`Next: ${nextStep().label}`, primary: true, fn: runNextStep },
      ...(!app.game && app.leftGame ? [resumeAction()] : []),
      ...(puzzles ? [{ label: T('More puzzles'), fn: () => { location.hash = 'puzzles'; } }] : []),
    ],
  });
  gameAgain();
}
