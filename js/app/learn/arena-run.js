// Rated puzzles and the puzzle rush.

import { moveFacts, scoreToCp, settledNet } from '../../analysis.js';
import * as Arena from '../../arena.js';
import * as Coach from '../../coach.js';
import { L as W, t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Plan from '../../plan.js';
import * as Progress from '../../progress.js';
import * as Show from '../../show.js';
import { setStatus, syncBoard } from '../board/board.js';
import { legalLine, lineToShow, tell } from '../board/demo.js';
import { clearLog, drawDock, say, setShapes } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, el, mateAgainst, side } from '../core/util.js';
import { exitReplay } from '../game/replay.js';
import { exitReview } from './review-answer.js';
import { keepAnswer, setMode } from './review.js';
import { noteDay } from '../pages/home.js';
import { refreshChrome, showView } from '../router.js';

// 5,000 positions, fetched the first time they are needed.
let packing = null;
const getPack = () => packing || (packing = import('../../pack.js').then((m) => Arena.parse(m.PACK)).catch((e) => { packing = null; throw e; }));

export async function beginBoard(source) {
  if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
  location.hash = 'puzzles';
  app.replay = null; app.opening = null;
  setMode('review');
  showView('board');
  document.body.classList.toggle('rushing', source === 'rush'); $('rush-panel').hidden = true;
  app.review = { queue: [], i: 0, source, right: 0, note: '', card: {}, chess: new Chess(), you: 'w', done: true, hintRung: 0, attempts: 0 };
  clearLog(); setShapes([], []); $('verdict').replaceChildren();
  refreshChrome(); syncBoard();
  return app.review;
}

async function startArena(source, opts = {}) {
  const r = await beginBoard(source);
  Object.assign(r, opts, { missed: [], count: 0, skip: new Set(Arena.state(app.data.profile).seen) });
  setStatus(T('Fetching the puzzles'));
  try { r.pack = await getPack(); } catch {
    if (r !== app.review) return;
    setStatus('');
    say({ tone: 'bad', title: T('The puzzles did not load'), lines: [T('Check your connection and try again.')], actions: [{ label: T('Try again'), primary: true, fn: () => startArena(source, opts) }] });
    return;
  }
  if (r !== app.review) return;
  if (source === 'rush') {
    r.lives = Arena.LIVES;
    if (r.kind.minutes) r.ends = Date.now() + r.kind.minutes * 60000;
    r.clock = setInterval(() => { if (r !== app.review) { clearInterval(r.clock); return; } rushStatus(r); if (r.ends && Date.now() >= r.ends) endRush(r); }, 250);
  }
  arenaNext(r);
}

const rushStatus = (r) => {
  const left = r.ends ? Math.max(0, Math.ceil((r.ends - Date.now()) / 1000)) : null;
  const p = $('rush-panel'); p.hidden = false;
  const put = (q, t) => { const n = p.querySelector(q); if (n.textContent !== t) n.textContent = t; };
  put('.t', left === null ? '\u221e' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  put('.n', String(r.right));
  put('.lives', `${'\u2665'.repeat(r.lives)}${'\u2661'.repeat(Arena.LIVES - r.lives)}`);
  put('.turn', T`${W.side(r.you)} to move`);
  p.classList.toggle('low', left !== null && left <= 15);
  setStatus('');
};

export function arenaNext(r) {
  if (r !== app.review || r.ended) return;
  const rush = r.source === 'rush';
  const again = r.source === 'again';
  if (again && !r.list.length) { exitArena(); return; }
  const p = again ? r.list.shift() : Arena.pick(r.pack, { want: rush ? Arena.rushWant(r.count) : Arena.wanted(app.data.profile), tags: r.tags || '', skip: r.skip });
  if (app.dropPromo) app.dropPromo();
  r.skip.add(p.id); r.count += 1;
  const moves = p.moves.split(' ');
  const chess = new Chess(p.fen);
  r.card = { arena: p, fen: p.fen, best: moves[1] };
  r.chess = chess; r.you = chess.turn() === 'w' ? 'b' : 'w'; // the line starts with their move
  r.sol = moves; r.at = 0; r.asked = null; r.attempts = 0; r.hintRung = 0; r.done = true; r.answer = null; r.scored = false; r.landed = false;
  app.orientation = side(r.you);
  clearLog(); setShapes([], []); syncBoard();
  $('top-name').textContent = rush ? T('Rush') : T('Puzzles');
  if (rush) rushStatus(r); else setStatus(again ? T('Once more') : T`Your rating: ${Arena.state(app.data.profile).r}`);
  const sideName = W.side(r.you);
  const card = r.card;
  setTimeout(() => {
    if (r !== app.review || r.card !== card || r.ended) return;
    arenaPlay(r, moves[0]); r.at = 1;
    card.fen = r.chess.fen(); r.from = card.fen;
    r.pre = null;
    r.asked = { hint: () => arenaHint(r), reveal: () => arenaReveal(r) };
    r.done = false; syncBoard();
    if (rush) { rushStatus(r); return; }
    say({ tone: 'quiz', title: T`${sideName} to move`, lines: [r.chess.isCheck() ? T('You are in check.') : '', T('Find the best move. Play every move of the answer.')] });
  }, rush ? 250 : 550);
}

function arenaPlay(r, uci) {
  const m = r.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  syncBoard();
  sound(m.captured ? 'capture' : 'move');
  return m;
}

export function arenaScore(r, ok) {
  noteDay();
  if (r.scored) return;
  r.scored = true; r.ok = ok;
  const p = r.card.arena;
  if (!ok) r.missed.push(p);
  if (r.source === 'again') { if (ok) r.right += 1; return; }
  Arena.markSeen(app.data.profile, p.id);
  if (r.source === 'rated') { r.gain = Arena.rate(app.data.profile, p, ok, r.tags ? 0.5 : 1); Progress.remember(app.data.profile, [], Arena.state(app.data.profile).r); setStatus(T`Your rating: ${Arena.state(app.data.profile).r}`); }
  if (ok) r.right += 1;
  Plan.today(app.data.profile).puzzles += 1;
  app.store.save('profile');
}

export function onArenaMove(r, mv) {
  const want = r.sol[r.at];
  const facts = moveFacts(r.chess.fen(), mv);
  if (!facts) { syncBoard(); return; }
  // Any checkmate is the answer, whatever the line says.
  if (facts.uci !== want && !facts.mate) {
    sound('wrong');
    if (r.source === 'rush') { rushMiss(r); return; }
    arenaScore(r, false);
    r.attempts += 1;
    syncBoard();
    arenaWhyNot(r, facts);
    return;
  }
  if (facts.mate) r.sol = [...r.sol.slice(0, r.at), facts.uci]; // his mate is the one that gets explained
  arenaPlay(r, facts.uci);
  setShapes([], []);
  r.at += 1;
  if (facts.mate || r.at >= r.sol.length) { arenaSolved(r); return; }
  r.done = true; syncBoard();
  const card = r.card;
  setTimeout(() => { if (r !== app.review || r.card !== card || r.ended) return; arenaPlay(r, r.sol[r.at]); r.at += 1; r.done = false; syncBoard(); }, r.source === 'rush' ? 220 : 420);
}

const clearArenaNotes = () => { for (const old of document.querySelectorAll('#log .msg.arena-no')) old.remove(); if (app.asideRow) { app.asideRow = null; drawDock(); } };

// What is wrong with the move he tried, from a short search: the reply that spoils it, and a way to see it.
async function arenaWhyNot(r, facts) {
  const { card, at } = r; const fen = r.chess.fen();
  let mine = null;
  try { mine = (await app.engine.search(fen, { movetime: 220, searchmoves: [facts.uci] })).lines[0]; } catch { mine = null; }
  if (r !== app.review || r.card !== card || r.at !== at || r.done) return;
  clearArenaNotes();
  const pv = mine && mine.pv && mine.pv[0] === facts.uci ? mine.pv : [facts.uci];
  const diag = mine ? Coach.diagnose(facts, { reply: pv[1] || null, replyMate: mateAgainst(mine.score) }) : { tag: 'other', lines: [], shapes: [] };
  const later = settledNet(fen, legalLine(fen, pv), r.you) < 0; const worse = Boolean(mine) && scoreToCp(mine.score) < -150;
  const punish = later ? legalLine(fen, pv).slice(0, 8) : lineToShow(fen, pv, r.you);
  const box = say({
    tone: 'bad', title: T`Not ${facts.san}`,
    lines: diag.tag === 'other' || !diag.lines.length ? [later ? T('It loses material a few moves later.') : worse ? T('After this the position turns against you. There is something much stronger here.') : T('It loses nothing, but there is something much stronger here.')] : diag.lines.slice(0, 2),
    shapes: diag.shapes, aside: true,
    actions: (diag.tag !== 'other' || later) && punish.length > 1 ? [{ label: T('Show me why not'), fn: () => { tell([...Show.lineFrames(fen, punish, r.you, { verdict: true }), { fen, last: null, tone: 'hint', text: T('Back to the position. Something better is there: look again.'), shapes: [] }], { title: T`After ${facts.san}`, tone: 'bad', you: r.you }); } }] : [],
  });
  box.classList.add('arena-no');
}

function arenaSolved(r) {
  clearArenaNotes();
  r.done = true; r.asked = null;
  sound('right');
  arenaScore(r, true);
  if (r.source === 'rush') { rushStatus(r); const card = r.card; syncBoard(); setTimeout(() => { if (r === app.review && r.card === card) arenaNext(r); }, 380); return; }
  arenaTalk(r, r.ok ? T('Solved') : T('That is it'), 'good');
}

// The words after a puzzle: what it was about, what it did to the rating, and why the first move works.
function arenaTalk(r, title, tone) {
  const p = r.card.arena;
  const line = r.sol.slice(1);
  const mateIn = /[123]/.test(p.tags) ? (line.length + 1) / 2 : 0;
  const f = moveFacts(r.from, line[0]);
  keepAnswer(r, r.from, line[0], line, mateIn);
  const why = f ? Coach.explainGood(f, { mateIn }) : { lines: [] };
  const gain = r.source === 'rated' ? (r.gain >= 0 ? T`Rating +${r.gain}.` : T`Rating \u2212${-r.gain}.`) : '';
  syncBoard();
  say({
    tone, title, explain: true, rule: why.rule,
    lines: [T`This was ${Arena.nameOf(p.tags)}, difficulty ${p.r}. ${gain}`, Arena.tellOf(p.tags), ...why.lines.slice(0, mateIn ? 1 : 2)],
    actions: [{ label: T('Show me why'), fn: () => { tell(Show.lineFrames(r.from, line, r.you, { why: true, mateIn, verdict: line.length > 1 }), { title: T`Why ${f.san} works`, tone: 'good', you: r.you, stay: true, sandbox: true }); } },
      { label: r.source === 'again' && !r.list.length ? T('Done') : T('Next puzzle'), primary: true, fn: () => arenaNext(r) }],
  });
}

function arenaHint(r) {
  if (r.source === 'rush' || r.done) return;
  const uci = r.sol[r.at];
  r.hintRung += 1;
  // The idea is free. Being shown the piece is help: from there the puzzle counts as missed.
  if (r.hintRung === 1) { say({ tone: 'hint', title: T('Hint'), lines: [T`Think of this: ${Arena.nameOf(r.card.arena.tags)}. ${Arena.tellOf(r.card.arena.tags)}`, r.scored ? '' : T('This hint is free. The next one counts as a miss.')] }); return; }
  arenaScore(r, false);
  say({ tone: 'hint', title: T('Hint'), lines: [T('This piece moves.')], shapes: [{ orig: uci.slice(0, 2), brush: 'blue' }] });
}

function arenaReveal(r) {
  if (r.source === 'rush' || r.done) return;
  arenaScore(r, false);
  r.done = true; r.asked = null;
  setShapes([], []); clearArenaNotes();
  const card = r.card;
  const go = () => {
    if (r !== app.review || r.card !== card) return;
    if (r.at < r.sol.length) { arenaPlay(r, r.sol[r.at]); r.at += 1; setTimeout(go, 650); return; }
    arenaTalk(r, T('The answer'), 'hint');
  };
  go();
}

export function rushMiss(r) {
  arenaScore(r, false);
  r.lives -= 1; r.done = true; r.asked = null;
  rushStatus(r); syncBoard();
  const uci = r.sol[r.at]; const card = r.card;
  setShapes([{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush: 'green' }], []);
  setTimeout(() => { if (r !== app.review || r.card !== card) return; if (r.lives <= 0) endRush(r); else arenaNext(r); }, 1100);
}

function endRush(r) {
  if (r !== app.review || r.ended) return;
  if (app.dropPromo) app.dropPromo();
  r.ended = true; r.done = true; r.asked = null;
  clearInterval(r.clock);
  const res = Arena.rushDone(app.data.profile, r.kind.id, r.right);
  app.store.save('profile');
  sound(res.record && r.right ? 'win' : 'right');
  clearLog(); setShapes([], []); syncBoard();
  $('rush-panel').hidden = true; document.body.classList.remove('rushing');
  setStatus(T`${r.right} solved`);
  const missed = r.missed.slice();
  say({
    tone: res.record && r.right ? 'good' : 'info', title: r.right === 1 ? T('You solved 1 puzzle') : T`You solved ${r.right} puzzles`,
    lines: [res.record && r.right ? (res.was ? T`A new best for this mode. Before: ${res.was}.` : T('Your first result in this mode.')) : T`Your best for this mode is ${res.best}.`, missed.length ? T('Going over the ones you missed is worth more than another run.') : ''],
    actions: [...(missed.length ? [{ label: missed.length === 1 ? T('Go over the one I missed') : T`Go over the ${missed.length} I missed`, primary: true, fn: () => startArena('again', { list: missed }) }] : []),
      { label: T('Another run'), primary: !missed.length, fn: () => startArena('rush', { kind: r.kind }) }],
  });
}

// A run that is left before its end still counts for the best.
export function bankRush(r) {
  if (!r || r.source !== 'rush' || r.ended) return;
  clearInterval(r.clock);
  r.ended = true;
  if (r.right) { Arena.rushDone(app.data.profile, r.kind.id, r.right); app.store.save('profile'); }
}

function exitArena() { exitReview(false); location.hash = 'puzzles'; }

// The card on the Puzzles page: the rating with its course, the ideas to choose from, and the rush.
export function arenaCards() {
  const a = Arena.state(app.data.profile);
  const card = el('div', 'card');
  card.append(el('h2', '', T('Rated puzzles')));
  const top = el('div', 'arena-top');
  const num = el('div', 'arena-num'); num.append(el('b', '', String(a.r)), el('span', 'tiny', a.n ? (a.n === 1 ? T('after 1 puzzle') : T`after ${a.n} puzzles`) : T('to start with')));
  top.append(num);
  if (a.log.length > 1) {
    const log = a.log.slice(-60); const lo = Math.min(...log) - 15; const hi = Math.max(...log) + 15;
    const pts = log.map((v, i) => `${i ? 'L' : 'M'}${((i / (log.length - 1)) * 300).toFixed(1)} ${(60 - ((v - lo) / (hi - lo)) * 60).toFixed(1)}`).join(' ');
    const g = el('div', 'arena-line');
    g.innerHTML = `<svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img"><path class="line" d="${pts}"/></svg>`;
    g.firstChild.setAttribute('aria-label', T`Your puzzle rating, from ${log[0]} to ${log[log.length - 1]}`);
    top.append(g);
  }
  card.append(top, el('p', '', T('5,000 positions from real games. They get harder when you solve them and easier when you miss. This number is only for puzzles: it is usually higher than your rating in games.')));
  const label = el('label', 'arena-pick', T('Idea')); const sel = el('select'); sel.id = 'arena-idea';
  for (const x of Arena.IDEAS) { const o = el('option', '', x.title); o.value = x.id; sel.append(o); }
  sel.value = app.data.profile.settings.idea || 'all';
  sel.addEventListener('change', () => { app.data.profile.settings.idea = sel.value; app.store.save('profile'); });
  label.append(' ', sel);
  const go = el('button', 'accent', T('Solve')); go.id = 'arena-go';
  go.addEventListener('click', () => startArena('rated', { tags: Arena.IDEAS.find((x) => x.id === sel.value).tags }));
  const row = el('div', 'row'); row.append(label, go); card.append(row);

  const rush = el('div', 'card');
  rush.append(el('h2', '', T('Puzzle rush')), el('p', '', T('As many as you can. Three misses end the run. It starts easy and gets harder.')));
  const modes = el('div', 'rush-modes');
  for (const k of Arena.RUSH) {
    const b = el('button', 'rush-mode'); b.dataset.rush = k.id;
    b.append(el('b', '', k.title), el('span', 'tiny', a.best[k.id] ? T`Best: ${a.best[k.id]}` : T('No run yet')));
    b.addEventListener('click', () => startArena('rush', { kind: k }));
    modes.append(b);
  }
  rush.append(modes);
  return [card, rush];
}
