// Exercises one after another: his own mistakes, themed puzzles, lesson positions.

import { moveFacts, scoreToCp, settledNet, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import * as Course from '../../course.js';
import { L as W, t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Plan from '../../plan.js';
import { THEMES } from '../../puzzles.js';
import * as Show from '../../show.js';
import * as Teach from '../../teach.js';
import { setStatus, syncBoard } from '../board/board.js';
import { endTell, fenAfter, legalLine, lineToShow, tell, trimQuiet } from '../board/demo.js';
import { setPing } from '../board/pings.js';
import { cancelAsk } from '../board/questions.js';
import { clearThought } from '../coach/ai.js';
import { clearDock, clearLog, lock, say, setShapes } from '../coach/log.js';
import { refreshQuick } from '../coach/quick.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, mateAgainst, mateFor, side } from '../core/util.js';
import { analyse } from '../game/loop.js';
import { askAny } from './any.js';
import { bankRush, onArenaMove } from './arena-run.js';
import { onFamousMove } from './famous.js';
import { startPlayout } from './playout-run.js';
import { askCard, finishCard, nextAction, nextCard, onTaskMove, revealAnswer } from './review-answer.js';
import { refreshChrome, showView } from '../router.js';

export function setMode(m) {
  if (app.dropPromo) app.dropPromo();
  bankRush(app.review);
  document.body.classList.remove('rushing');
  cancelAsk();
  endTell(true);
  clearThought();
  app.mode = m;
  if (m !== 'review') app.opening = null;
  for (const name of ['game', 'review', 'replay']) document.body.classList.toggle(`mode-${name}`, m === name);
  document.body.classList.toggle('rival', m === 'game' && Boolean(app.game && app.game.rival && !app.game.over));
  for (const b of document.querySelectorAll('.controls button:not(.show-ctl), .quick button[data-modes]')) b.hidden = !(b.dataset.modes || '').split(' ').includes(m);
  app.talkRun = null;
  refreshQuick();
  setPing(false);
  if (app.data) refreshChrome();
}

export const puzzleCard = (p, hide) => ({ id: p.id, fen: p.fen, best: p.best, tag: p.theme, puzzle: true, mixed: Boolean(hide) });
function lessonCard(theme) {
  const L = Teach.lesson(theme);
  return L ? { lesson: theme, fen: L.example.fen, best: L.example.best } : null;
}

export function startPuzzles(list, mixed) {
  startReview(list.map((p) => puzzleCard(p, mixed)), 'puzzles');
}

// The day's set from the plan: a lesson first when it brings a new idea.
export function startPuzzleSet(set) {
  const first = set.lesson ? lessonCard(set.lesson) : null;
  startReview([...(first ? [first] : []), ...set.cards.map(({ p, hide }) => puzzleCard(p, hide))], 'puzzles');
}

// One idea from the Puzzles page: its lesson the first time (or when asked for), then practice.
export function startTheme(theme, withLesson) {
  const seen = Boolean((app.data.profile.lessons || {})[theme]);
  const first = withLesson || !seen ? lessonCard(theme) : null;
  const ex = Teach.examplePuzzle(theme); // kept out of the practice sets: it is the lesson's own
  const picked = Plan.pickPuzzles(app.data.profile, { theme, n: 8, exclude: new Set(ex ? [ex.id] : []) });
  // Positions already seen today wait until tomorrow; when nothing else is left, the set is practice only.
  const fresh = picked.filter((p) => !Plan.seenToday(app.data.profile, p.id));
  const list = fresh.length ? fresh : picked;
  const step = Course.STEPS.find((x) => x.type === 'theme' && x.ref === theme);
  const st = step ? Course.standing(step, app.data.profile) : null;
  const note = !fresh.length ? T('You have been through every position of this idea today, so this set is practice: it does not count towards the step. Fresh ones count again tomorrow.')
    : st && !st.done ? T`Your first try is what counts. To pass this step: ${Course.THEME_NEED} of your last ${Course.THEME_SPAN} right first try.${st.text === T('not started') ? '' : T` You stand at ${st.text}${st.more ? T`: ${st.more} more in a row would do it` : ''}.`}`
      : '';
  startReview([...(first ? [first] : []), ...list.map((p) => puzzleCard(p, false))], 'puzzles', note);
}

// What counts in a set: not its example, not a position that comes back, not one from an earlier lesson.
export const scored = (c) => !c.lesson && !c.intro && !c.again && !c.mix;

export function startReview(cards, source, note = '') {
  if (!cards.length) return;
  location.hash = source === 'deck' ? 'review' : source === 'puzzles' ? 'puzzles' : 'play';
  showView('board');
  setMode('review');
  app.replay = null; app.opening = null;
  app.review = { queue: cards.slice(), i: 0, source, right: 0, note };
  refreshChrome();
  clearLog();
  loadCard();
}

export function loadCard() {
  const card = app.review.queue[app.review.i];
  app.review.card = card; app.review.chess = new Chess(card.fen); app.review.you = app.review.chess.turn();
  app.review.first = null; app.review.asked = null;
  app.review.attempts = 0; app.review.done = Boolean(card.lesson); app.review.hintRung = 0; app.review.ladder = null; app.review.answer = null; app.review.landed = false;
  clearDock();
  app.pinged = [];
  app.review.pre = analyse(card.fen); app.review.pre.catch(() => {});
  app.orientation = side(app.review.you);
  $('verdict').replaceChildren();
  const sideName = W.side(app.review.you);
  const total = app.review.queue.filter(scored).length;
  const at = app.review.queue.slice(0, app.review.i + 1).filter(scored).length;
  const aside = card.again ? T('Once more') : card.mix ? T('Something from before') : '';
  $('top-name').textContent = card.lesson || card.task ? T('Lesson') : card.puzzle ? T('Puzzles') : T('From your games');
  setStatus(card.lesson ? T('New idea') : aside || T`${at} of ${total}`);
  setShapes([], []);
  if (card.lesson) {
    showLesson(app.review, card);
  } else if (card.any) {
    askAny(app.review, card, aside || T`Position ${at} of ${total}`);
    return;
  } else if (card.mix) {
    say({ title: aside, lines: [T`Find the best move for ${sideName}. I am not saying which idea it is.`, app.review.chess.isCheck() ? T('You are in check.') : ''] });
  } else if (card.ask) {
    syncBoard();
    askCard(app.review, card, aside || T`Exercise ${at} of ${total}: ${app.review.lesson.title}`);
    return;
  } else if (card.task) {
    say({ title: aside || T`Exercise ${at} of ${total}: ${app.review.lesson.title}`, lines: [app.review.chess.isCheck() ? T('You are in check.') : '', `${card.prompt} ${T`You play ${sideName}.`}`] });
    if (card.last) showLast(app.review, card);
  } else if (card.puzzle) {
    const theme = THEMES[card.tag];
    say({ title: `${aside || T`Puzzle ${at} of ${total}`}${card.mixed ? '' : `: ${theme.title}`}`, lines: [card.mixed ? T`Find the best move for ${sideName}. I am not saying which idea it is.` : `${theme.prompt} ${T`${sideName} to move.`}`, app.review.chess.isCheck() ? T('You are in check.') : '', ...(at === 1 && app.review.note ? [app.review.note] : [])] });
  } else {
    say({ title: `${aside || T`Position ${at} of ${total}`}: ${Coach.TAG_LABEL[card.tag] || T('A slip')}`, lines: [card.played ? T`You played ${card.played} here. Find a better move for ${sideName}.` : T`You missed this one in a lesson. Find the best move for ${sideName}.`] });
  }
  syncBoard();
}

// A lesson about their last move plays that move first, so there is something to look at.
function showLast(r, card) {
  const { from, to } = { from: card.last.slice(0, 2), to: card.last.slice(2, 4) };
  setTimeout(() => {
    if (r !== app.review || r.card !== card || r.done) return;
    app.board.set({ lastMove: [from, to] });
    setShapes([{ orig: from, dest: to, brush: 'red' }], []);
  }, 60);
}

// A lesson: the idea in plain words, then one example that the learner plays himself on the board
// (a wrong move gets a reason and another try), then the positions that follow.
function showLesson(r, card) {
  const L = Teach.lesson(card.lesson);
  const sideName = W.side(r.you);
  // What to look at is drawn on the example before a word is read: the piece in danger, the threat, the loose piece.
  const lead = Show.lineFrames(card.fen, [card.best], r.you, { why: true })[0];
  const marks = lead && lead.fen === card.fen ? lead.shapes : [];
  say({
    title: T`New idea: ${L.concept.name}`, concept: card.lesson,
    lines: [T('Try it before I explain anything. A wrong move is fine here, and nothing counts.')],
    actions: [
      { label: T('Let me try it'), primary: true, fn: (b, row) => {
        lock(row);
        r.done = false; // the board is live from here: the learner plays the move
        syncBoard();
        say({ tone: 'quiz', title: T`Example: ${sideName} to move`, lines: [T`${THEMES[card.lesson].prompt} Play it on the board.`], shapes: marks,
          actions: [{ label: T('Show me instead'), fn: (b2, row2) => { lock(row2); lessonReveal(r, card); } }] });
      } },
      { label: T('Explain it first'), fn: (b, row) => {
        lock(row);
        say({ lines: [L.concept.plain, T`How to spot it: ${L.concept.spot}`], shapes: marks, concept: card.lesson, actions: [{ label: T('Show me'), primary: true, fn: (b2, row2) => { lock(row2); r.told = true; lessonReveal(r, card); } }] });
      } },
      { label: T('I know this'), fn: (b, row) => lessonDone(card, row) },
    ],
  });
}

function lessonDone(card, row) {
  if (row) lock(row);
  (app.data.profile.lessons || (app.data.profile.lessons = {}))[card.lesson] = Date.now();
  app.store.save('profile');
  nextCard();
}

// What follows the example, whether the learner found it or was shown it.
export function lessonAfter(r, card, extra = []) {
  const L = Teach.lesson(card.lesson);
  const left = r.queue.length - r.i - 1;
  say({
    lines: [...(r.told ? [] : [L.concept.plain, T`How to spot it: ${L.concept.spot}`]), left ? T`That is the whole idea. Now you: ${left} more position${left === 1 ? '' : 's'}.` : T('That is the whole idea.')], ask: L.concept.ask,
    actions: [...extra, { label: left ? T('My turn') : T('Done'), primary: true, fn: (b, row) => lessonDone(card, row) }],
  });
}

// The coach plays the example's answer himself and explains it.
export async function lessonReveal(r, card) {
  if (r !== app.review || r.card !== card) return;
  r.done = true;
  syncBoard();
  let pre = null;
  try { pre = await r.pre; } catch { pre = null; }
  if (r !== app.review || r.card !== card) return;
  const top = pre && pre.lines[0] && pre.lines[0].uci === card.best ? pre.lines[0] : null;
  const mateIn = top ? mateFor(top.score) : 0;
  const f = moveFacts(card.fen, card.best);
  const why = Coach.explainGood(f, { mateIn });
  keepAnswer(r, card.fen, card.best, top ? top.pv : [card.best], mateIn);
  say({ tone: 'hint', title: T`The move: ${f.san}`, lines: why.lines, rule: why.rule, shapes: why.shapes, concept: card.lesson });
  await showWhy();
  if (r !== app.review || r.card !== card) return;
  lessonAfter(r, card, [{ label: T('Show it again'), fn: () => { showWhy(); } }]);
}

// The answer to the position on the board, kept so that it can be shown and played on.
export const threatLine = (card) => (card.mates ? T`Their last move threatened checkmate: ${card.threat}.` : T`Their last move threatened ${card.threat}.`);

export function keepAnswer(r, fen, uci, pv, mateIn, only = false) {
  const known = r.card && r.card.line ? legalLine(fen, r.card.line.split(' ')) : []; // a checked solution goes before a quick search
  r.answer = { only: Boolean(only), fen, uci, pv: known.length > 1 && known[0] === uci && fen === r.card.fen ? known : pv && pv[0] === uci ? pv : [uci], mateIn: mateIn || 0 };
}

// The answer played on the board with its reasons drawn: what to notice, the move, and why it works.
// From any picture he can move the pieces himself to try something else.
// How far to play the answer out so that its point is seen: the short line, or as much of the full one as it takes
// until what is won is on the board.
function tellingLine(a, you, concept) {
  const short = Teach.bestLine(a.fen, a.pv, a.mateIn, concept) || [a.uci];
  if (a.mateIn) return { line: short, verdict: false };
  const whole = legalLine(a.fen, a.pv).slice(0, 11); const goal = settledNet(a.fen, whole, you);
  if (a.only && goal <= 0) return { line: whole.slice(0, 5), verdict: false }; // the point is in what follows, not in what is taken
  if (goal <= settledNet(a.fen, short, you)) return { line: short, verdict: short.length > 1 && (goal > 0 || settledNet(a.fen, short, you) >= 0) };
  for (let n = short.length + 1; n <= whole.length; n++) if (settledNet(a.fen, whole.slice(0, n), you) >= goal) return { line: whole.slice(0, n), verdict: true };
  return { line: whole, verdict: true };
}
export function showWhy() {
  const r = app.review;
  const a = r && r.answer;
  const f = a ? moveFacts(a.fen, a.uci) : null;
  if (!f) return Promise.resolve(false);
  const concept = Teach.conceptOfMove(f, { mateIn: a.mateIn });
  const { line, verdict } = tellingLine(a, r.you, concept);
  return tell(Show.lineFrames(a.fen, line, r.you, { why: true, mateIn: a.mateIn, only: a.only, verdict }), { title: T`Why ${f.san} works`, tone: 'good', you: r.you, stay: true, sandbox: true });
}

// After the answer: the coach plays on, both sides' best moves, so he sees what the position turns into.
export async function playOut() {
  const r = app.review;
  const a = r && r.done && !app.opening ? r.answer : null;
  if (!a) return false;
  const card = r.card;
  const WANT = 8;
  let pv = legalLine(a.fen, a.pv).slice(0, WANT);
  let end = fenAfter(a.fen, pv);
  for (let k = 0; k < 3 && pv.length < WANT && !new Chess(end).isGameOver(); k++) {
    let more = null;
    try { more = (await app.engine.search(end, { movetime: 500 })).lines[0]; } catch { more = null; }
    if (r !== app.review || r.card !== card) return true;
    const add = more ? legalLine(end, more.pv).slice(0, WANT - pv.length) : [];
    if (!add.length) break;
    pv = [...pv, ...add];
    end = fenAfter(a.fen, pv);
  }
  const answered = r.chess.fen() !== a.fen; // his move is already on the board
  const from = answered ? fenAfter(a.fen, [a.uci]) : a.fen;
  const rest = trimQuiet(from, answered ? pv.slice(1) : pv, Math.min(4, (answered ? pv.length - 1 : pv.length)));
  if (!rest.length) {
    const over = new Chess(from);
    say({ lines: [over.isCheckmate() ? T('Nothing comes next: it is checkmate, and the game ends there.') : T('Nothing comes next: the game ends there.')] });
    return true;
  }
  tell(Show.lineFrames(from, rest, r.you, { verdict: true, base: a.fen }), { title: T('What happens next'), you: r.you, stay: true, sandbox: true });
  return true;
}

// The buttons under a solved or revealed position.
export function answerActions(r, again) {
  const f = r.answer ? moveFacts(r.answer.fen, r.answer.uci) : null;
  return [
    { label: again ? T('Show it again') : T('Show me why'), fn: () => { showWhy(); } },
    ...(f && !f.mate ? [{ label: T('Play it out'), fn: () => { playOut(); } }] : []),
    ...(r.source === 'deck' || r.source === 'postgame' ? [{ label: T('Play on against a bot'), fn: () => startPlayout(r.card) }] : []),
  ];
}

export async function onReviewMove(mv) {
  const r = app.review;
  if (!r || r.done) { syncBoard(); return; }
  if (r.source === 'famous') { onFamousMove(r, mv); return; }
  if (r.card.arena) { onArenaMove(r, mv); return; }
  const card = r.card;
  const facts = moveFacts(card.fen || r.chess.fen(), mv);
  if (!facts) { syncBoard(); return; }
  if (r.first) { r.first(facts); return; }
  if (card.only) { onTaskMove(r, card, facts, mv); return; }
  let pre;
  try { pre = await r.pre; } catch { syncBoard(); return; }
  if (r !== app.review || r.card !== card) return;
  const best = pre.lines[0];
  let mine = pre.lines.find((l) => l.uci === facts.uci);
  if (!mine) { try { mine = (await app.engine.search(card.fen, { movetime: 250, searchmoves: [facts.uci] })).lines[0]; } catch { mine = null; } }
  if (!best || !mine || r !== app.review || r.card !== card) { syncBoard(); return; }
  const drop = Math.max(0, winPct(scoreToCp(best.score)) - winPct(scoreToCp(mine.score)));
  const second = pre.lines[1];
  const extra = { mateIn: mateFor(best.score), wins: 0, only: Boolean(second) && winPct(scoreToCp(best.score)) - winPct(scoreToCp(second.score)) >= 18 };
  const minePv = mine.pv && mine.pv[0] === facts.uci ? mine.pv : [facts.uci];
  const theme = card.tag === 'missed_mate' && extra.mateIn && extra.mateIn <= 2 ? `mate${extra.mateIn}` : card.lesson || card.tag || null;
  const known = card.line ? legalLine(card.fen, card.line.split(' ')) : legalLine(card.fen, best.pv).slice(0, 11);
  if (known[0] === best.uci || known[0] === card.best) extra.wins = settledNet(card.fen, known, r.you);
  const bestFacts = moveFacts(card.fen, best.uci);
  // The stored answer is always right, whatever today's search thinks of it. Any other move is judged by
  // the job the puzzle sets: a move that does the job is right, even when the engine likes another more.
  const exact = facts.uci === best.uci || facts.uci === card.best;
  const judged = exact ? { ok: true, close: true, lines: [] } : Coach.judgeTry(theme, facts, {
    drop, best: bestFacts, bestMate: extra.mateIn, reply: minePv[1] || null,
    bestNet: settledNet(card.fen, legalLine(card.fen, best.pv), r.you), mineNet: settledNet(card.fen, legalLine(card.fen, minePv), r.you),
    mineMate: mine.score.mate > 0 ? mine.score.mate : 0, lostMate: mateAgainst(mine.score),
  });
  if (judged.ok) {
    r.done = true;
    r.chess.move(mv);
    syncBoard();
    keepAnswer(r, card.fen, facts.uci, facts.uci === best.uci ? best.pv : minePv, facts.uci === best.uci ? extra.mateIn : 0, exact && extra.only);
    const mine = facts.uci === best.uci ? extra : exact ? { wins: extra.wins } : {};
    const why = judged.close ? Coach.explainGood(facts, mine) : { lines: judged.lines, rule: '', shapes: [{ orig: facts.from, dest: facts.to, brush: 'green' }] };
    const concept = judged.close ? Teach.conceptOfMove(facts, mine) : null;
    const struggled = r.attempts > 0 || r.hintRung > 0;
    // The stronger move, when his own did the job another way: shown on the board if he wants it.
    const stronger = !judged.close && bestFacts ? [{ label: T`Show ${bestFacts.san}`, fn: () => {
      const line = Teach.bestLine(card.fen, best.pv, extra.mateIn, Teach.conceptOfMove(bestFacts, extra)) || [best.uci];
      tell(Show.lineFrames(card.fen, line, r.you, { why: true, mateIn: extra.mateIn, verdict: line.length > 1 }), { title: T`The stronger move: ${bestFacts.san}`, tone: 'good', you: r.you, stay: true, sandbox: true });
    } }] : [];
    finishCard(r.attempts === 0 && r.hintRung === 0); // with a hint it is solved, but not on his own
    sound('right');
    const head = judged.close ? `${r.attempts ? T('That is it') : T('Exactly')}: ${facts.san}` : T`Good: ${facts.san}`;
    if (card.lesson) {
      say({ tone: 'good', title: head, lines: why.lines, rule: why.rule, shapes: why.shapes, concept: card.lesson });
      lessonAfter(r, card, [{ label: T('Show me why'), fn: () => { showWhy(); } }, ...stronger]);
      return;
    }
    const explain = (tone, title) => say({
      tone, title, lines: card.threat ? [threatLine(card), ...why.lines.slice(0, 2)] : why.lines, rule: why.rule, shapes: why.shapes, concept: concept || undefined, explain: true,
      spot: r.landed ? Teach.CONCEPTS.safety.spot : struggled && concept ? Teach.CONCEPTS[concept].spot : undefined,
      actions: [...answerActions(r), ...stronger, nextAction()],
    });
    // With the idea's name hidden, check that he can say why it works.
    const wq = judged.close && card.puzzle && card.mixed && app.data.profile.settings.questions !== false && (struggled || Math.random() < 0.6) ? Teach.whyQuestion(facts, mine) : null;
    if (!wq) { explain('good', judged.close ? T`Correct: ${facts.san}` : head); return; }
    say({ tone: 'quiz', title: T`Correct: ${facts.san}`, lines: [wq.prompt], actions: wq.options.map((o) => ({ label: o.text, fn: (b, row) => {
      lock(row);
      Teach.recordSkill(app.data.profile, 'why', o.ok);
      app.store.save('profile');
      sound(o.ok ? 'right' : 'wrong');
      explain(o.ok ? 'good' : 'hint', o.ok ? T('Yes, that is why.') : T`Not quite. ${wq.answer}.`);
    } })) });
    return;
  }
  r.attempts += 1;
  sound('wrong');
  if (facts.newHanging.some((h) => h.why === 'moved-into-attack')) r.landed = true; // his slip was the square he moved to
  const diag = Coach.diagnose(facts, { reply: minePv[1] || null, replyMate: mateAgainst(mine.score) });
  // What exactly the move leaves undone: the puzzle's own job first, then what the reply shows, never a vague line.
  const said = card.threat && diag.tag === 'other' ? [threatLine(card), T('Your move does not stop it.')] : judged.lines.length && (diag.tag === 'other' || (judged.sharp && diag.tag !== 'allowed_mate' && (theme === 'mate1' || theme === 'mate2'))) ? judged.lines : diag.lines.slice(0, 2);
  syncBoard();
  const punish = lineToShow(card.fen, minePv, r.you);
  const whyNot = punish.length > 1 ? [{ label: T('Show me why not'), fn: () => {
    const frames = Show.lineFrames(card.fen, punish, r.you, { verdict: true });
    frames.push({ fen: card.fen, last: null, tone: 'hint', text: T('Back to the position. Something better is there: look again.'), shapes: [] });
    tell(frames, { title: T`After ${facts.san}`, tone: 'bad', you: r.you });
  } }] : [];
  if (r.attempts >= 3) {
    say({ tone: 'bad', title: T`Not ${facts.san}`, lines: said });
    if (card.lesson) lessonReveal(r, card); else revealAnswer();
    return;
  }
  const again = card.lesson && r.attempts === 2 ? T`Look again: ${Teach.lesson(card.lesson).concept.spot}` : T('Try again.');
  say({ tone: 'bad', title: T`Not ${facts.san}`, lines: [...said, again], shapes: diag.shapes, aside: true, actions: whyNot });
}
