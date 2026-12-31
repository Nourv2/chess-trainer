// Openings in depth: training an answer to every reply, to move ten.

import { moveFacts, scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import * as Course from '../../course.js';
import * as Depth from '../../depth.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import { setStatus, syncBoard } from '../board/board.js';
import { clearLog, say, setShapes } from '../coach/log.js';
import { moveSound, sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, mateAgainst, side, sleep } from '../core/util.js';
import { engineDown } from '../game/loop.js';
import { exitReplay } from '../game/replay.js';
import { dailyDone, dailyOver } from '../learn/daily.js';
import { setMode } from '../learn/review.js';
import { stageDone } from './page.js';
import { noteDay } from '../pages/home.js';
import { refreshChrome, showView } from '../router.js';

// Their side plays what people really play here, move after move to move ten; he answers each one. What he misses comes
// back first. Where the counted replies end, the engine picks a sensible move for them and any good answer counts.
export async function startDepth(id, opts = {}) {
  const op = Course.opening(id); if (!op) return;
  if (app.mode === 'replay') exitReplay();
  location.hash = 'play'; showView('board');
  setMode('review'); // first: it banks a rush that is still running
  app.review = null; app.replay = null;
  const o = { op, lib: true, deep: { tree: null, run: 0, under: opts.under || null, seen: 0 }, queue: [0], k: 0, phase: 'load', busy: true, chess: new Chess(), sans: [], i: 0 };
  app.opening = o;
  refreshChrome(); clearLog(); $('verdict').replaceChildren(); setShapes([], []);
  app.orientation = side(op.side); $('top-name').textContent = op.short; setStatus(T('Fetching the replies')); syncBoard();
  try { o.deep.tree = await Depth.load(id); } catch {
    if (app.opening !== o) return;
    setStatus(''); say({ tone: 'bad', title: T('The replies did not load'), lines: [T('Check your connection and try again.')], actions: [{ label: T('Try again'), primary: true, fn: () => startDepth(id, opts) }] });
    return;
  }
  if (app.opening === o) nextDepthRun(o);
}

const depthNo = (o) => Math.floor((o.sans.length - (o.chess.turn() === o.op.side && o.op.side === 'b' ? 1 : 0)) / 2) + 1; // the number of the move being played
export async function nextDepthRun(o) {
  if (app.opening !== o) return;
  const d = o.deep; const st = Depth.state(app.data.profile, o.op.id); const token = {};
  const goal = Depth.target(d.tree, st, Math.random, d.under);
  Object.assign(o, { token, phase: 'watch', busy: true, chess: new Chess(), sans: [], misses: 0 });
  Object.assign(d, { run: d.run + 1, lost: false, path: goal ? goal.seq : [], next: d.tree.first, q: null, live: false, right: 0, asked: 0, res: null });
  clearLog(); setShapes([], []); syncBoard();
  setStatus(T`Run ${d.run}`);
  if (d.run === 1) say({ title: T`${o.op.short}: every reply`, lines: [T('I play what people really play here, up to move ten. You answer. What you miss comes back first.')] });
  // The way to the first position he has to think about is played for him.
  const way = d.tree.root.slice(); let next = d.tree.first; let i = way.length;
  while (i < d.path.length) {
    const m = next.find((x) => x.san === d.path[i]); if (!m) break;
    const q = d.tree.pos[m.to];
    const asked = !d.under || i >= d.under.length; // "train from here" starts here: what lies before it is played for him
    if ((asked && (!Depth.known(st, q) || Depth.due(st, q))) || i + 1 >= d.path.length) break;
    way.push(m.san, q.a); next = q.next; i += 2;
  }
  for (const s of way) {
    await sleep(way.length > 8 ? 140 : 230);
    if (app.opening !== o || o.token !== token) return;
    const m = o.chess.move(s); o.sans.push(m.san); moveSound(m, m.color === o.op.side); syncBoard();
  }
  d.next = next;
  depthTheir(o);
}

// A sensible move for them where nothing has been counted: usually a good one, now and then an odd one.
async function depthLive(o) {
  const res = await app.engine.search(o.chess.fen(), { depth: 9, multipv: 8 });
  const top = winPct(scoreToCp(res.lines[0].score));
  const w = res.lines.map((l) => ({ l, w: Math.exp(-Math.max(0, top - winPct(scoreToCp(l.score))) / 5) }));
  let r = Math.random() * w.reduce((a, b) => a + b.w, 0);
  for (const x of w) { r -= x.w; if (r <= 0) return x.l.uci; }
  return w[0].l.uci;
}

async function depthTheir(o) {
  const d = o.deep; const { token } = o;
  o.busy = true; o.phase = 'watch'; o.misses = 0; d.res = null; d.scored = false; syncBoard();
  if (o.sans.length >= Depth.LAST || o.chess.isGameOver()) { depthOver(o); return; }
  setStatus(T`Move ${depthNo(o)} of ${Depth.TURNS}`);
  const wait = sleep(650);
  let pick = null; let uci = null;
  if (!d.live) {
    const i = o.sans.length;
    pick = d.path.length > i ? d.next.find((m) => m.san === d.path[i]) : null;
    if (!pick && d.next.length) pick = Depth.choose(d.tree, Depth.state(app.data.profile, o.op.id), d.next);
    if (!pick) d.live = true;
  }
  if (!pick) { try { uci = await depthLive(o); } catch { engineDown(); return; } }
  await wait;
  if (app.opening !== o || o.token !== token) return;
  const before = o.chess.fen();
  const m = o.chess.move(pick ? pick.san : { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  o.sans.push(m.san); moveSound(m, false);
  d.q = pick ? d.tree.pos[pick.to] : null; d.next = d.q ? d.q.next : [];
  o.fen = o.chess.fen();
  if (o.chess.isGameOver()) {
    syncBoard(); setShapes([{ orig: m.from, dest: m.to, brush: 'paleBlue' }]);
    d.lost = o.chess.isCheckmate();
    say({ tone: d.lost ? 'bad' : 'info', title: T`They play ${m.san}`, lines: [d.lost ? T('That is checkmate. This run ends here.') : T('That is a draw. This run ends here.')] });
    depthOver(o); return;
  }
  const f = moveFacts(before, m.from + m.to + (m.promotion || '')); const w = f ? Coach.whatChanged(f) : null;
  d.w = w; d.their = m;
  setShapes([{ orig: m.from, dest: m.to, brush: 'paleBlue' }]);
  o.phase = 'play'; o.busy = false; syncBoard(); setStatus(T`Move ${depthNo(o)} of ${Depth.TURNS}`);
  say({ tone: 'quiz', title: T`They play ${m.san}`, lines: [w && (w.hasThreat || (w.hasChance && !pick)) ? w.lines[0] : '', pick ? Depth.often(pick.share) : T('Nothing counted from here on: any good move is right.')] });
  if (!d.q) { try { const res = await app.engine.search(o.fen, { depth: 12, multipv: 5 }); if (app.opening === o && o.token === token && o.fen === res.fen) d.res = res; else if (app.opening === o && o.token === token) d.res = res; } catch { /* asked again with his answer */ } }
}

// Why the taught answer is good here: our own note where the move is in our lines, otherwise what the board shows.
export function depthWhy(o, san) {
  const fen = o.fen; const m = new Chess(fen).move(san); const uci = m.from + m.to + (m.promotion || '');
  const f = moveFacts(fen, uci);
  const note = o.op ? (Course.bookChoices(o.op, o.sans).find((b) => b.san === san) || {}).note : '';
  const extra = { retake: tookOn(o.sans) === m.to };
  const lines = note ? [note] : Coach.openingWhy(f, extra);
  return { m, uci, f, lines, extra };
}
// The square their last move took on, if it took something.
function tookOn(sans) {
  if (!sans.length || !sans[sans.length - 1].includes('x')) return null;
  const c = new Chess(); let last = null; for (const s of sans) last = c.move(s);
  return last.to;
}

async function depthJudge(o, uci) {
  const d = o.deep;
  if (!d.res) d.res = await app.engine.search(o.fen, { depth: 12, multipv: 5 });
  const l = d.res.lines.find((x) => x.uci === uci) || (await app.engine.search(o.fen, { depth: 12, searchmoves: [uci] })).lines[0];
  return { l, drop: l ? winPct(scoreToCp(d.res.lines[0].score)) - winPct(scoreToCp(l.score)) : 0 };
}

function depthScore(o, ok) {
  noteDay();
  const d = o.deep;
  if (d.scored) return;
  d.scored = true; d.asked += 1; if (ok) d.right += 1;
  if (d.q) { Depth.record(app.data.profile, o.op.id, d.q, ok); app.store.save('profile'); }
}

export async function onDepthMove(mv) {
  const o = app.opening; const d = o.deep; const { token } = o;
  if (o.phase !== 'play' || o.busy) { syncBoard(); return; }
  let m; try { m = new Chess(o.fen).move(mv); } catch { m = null; }
  if (!m) { syncBoard(); return; }
  const bare = (s) => s.replace(/[+#]/g, ''); const uci = m.from + m.to + (m.promotion || '');
  const want = d.q ? d.q.a : null;
  if (d.q && bare(m.san) === bare(want)) { depthRight(o, want, 'same'); return; }
  if (m.san.endsWith('#') || (d.q && d.q.alt.some((s) => bare(s) === bare(m.san)))) { depthRight(o, want || m.san, want && !m.san.endsWith('#') ? 'also' : 'same', m.san); return; }
  o.busy = true; o.chess.move(m.san); syncBoard(); setStatus(T('Checking your move'));
  let j; try { j = await depthJudge(o, uci); } catch { engineDown(); return; }
  if (app.opening !== o || o.token !== token) return;
  if (j.drop <= (d.q ? 4 : 7)) { depthRight(o, want || m.san, want ? 'fine' : 'same', m.san); return; }
  // Not good: what it costs, and another try.
  o.misses += 1; depthScore(o, false); sound('wrong');
  o.chess = new Chess(o.fen); o.busy = false; syncBoard();
  const f = moveFacts(o.fen, uci); const pv = j.l && j.l.pv && j.l.pv[0] === uci ? j.l.pv : [uci];
  const diag = f ? Coach.diagnose(f, { reply: pv[1] || null, replyMate: j.l ? mateAgainst(j.l.score) : null }) : { tag: 'other', lines: [], shapes: [] };
  const cost = diag.tag === 'other' || !diag.lines.length ? T('It gives away more than it needs to.') : diag.lines[0];
  if (o.misses >= 2) {
    const san = want || d.res.lines.map((l) => new Chess(o.fen).move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] }).san)[0];
    const y = depthWhy(o, san);
    setStatus(T('Play it.'));
    say({ tone: 'bad', title: T`The answer is ${san}`, lines: [...y.lines.slice(0, 2), T('Play it.')], shapes: [{ orig: y.m.from, dest: y.m.to, brush: 'green' }] });
    return;
  }
  setStatus(T('Try once more'));
  say({ tone: 'bad', title: T`Not ${m.san}`, lines: [cost, T('Try once more.')], shapes: diag.shapes });
}

function depthRight(o, san, how, his) {
  const d = o.deep; const first = o.misses === 0 && !d.scored;
  if (how === 'fine') { if (first) { d.scored = true; d.asked += 1; d.right += 1; } } else depthScore(o, first); // a playable move outside the taught ones is no proof that he knows the answer
  if (his && his.endsWith('#')) san = his; // his checkmate ends it, whatever the taught answer was
  const y = depthWhy(o, san);
  o.chess = new Chess(o.fen); o.chess.move(san); o.sans.push(san); o.busy = true; o.phase = 'watch';
  sound('right'); syncBoard();
  setShapes([{ orig: y.m.from, dest: y.m.to, brush: 'green' }]);
  say({ tone: 'good', title: how === 'also' ? T`${his} is just as good` : how === 'fine' ? T`${his} is playable` : T`${san}: right`, lines: [how === 'same' ? '' : T`I go on with ${san}: one answer is easier to remember.`, ...(how === 'same' ? y.lines : Coach.openingWhy(y.f, y.extra)).slice(0, 2)] });
  const { token } = o;
  const last = o.sans.length >= Depth.LAST - (o.op.side === 'w' ? 1 : 0) || o.chess.isGameOver();
  setTimeout(() => { if (app.opening !== o || o.token !== token) return; if (last) depthOver(o); else depthTheir(o); }, (how === 'same' ? 1500 : 2400) * app.demoPace);
}

export async function depthHint(o, reveal) {
  const d = o.deep;
  if (!d.q && !d.res) { // nothing counted here and the engine is still looking: wait for it before this counts as help
    if (d.looking) return;
    const { token, fen } = o; d.looking = true; setStatus(T('Looking for a good answer\u2026'));
    try { d.res = await app.engine.search(fen, { depth: 12, multipv: 5 }); } catch { d.looking = false; engineDown(); return; }
    d.looking = false;
    if (app.opening !== o || o.token !== token || o.fen !== fen || o.phase !== 'play' || o.busy) return;
    setStatus(T`Move ${depthNo(o)} of ${Depth.TURNS}`);
  }
  if (d.q) depthScore(o, false); else { d.scored = true; if (!o.misses) d.asked += 1; }
  o.misses = Math.max(o.misses, 1);
  const san = d.q ? d.q.a : d.res ? new Chess(o.fen).move({ from: d.res.lines[0].uci.slice(0, 2), to: d.res.lines[0].uci.slice(2, 4), promotion: d.res.lines[0].uci[4] }).san : null;
  if (!san) return;
  const y = depthWhy(o, san);
  if (reveal) say({ tone: 'hint', title: T`The move is ${san}`, lines: [...y.lines.slice(0, 2), T('Play it.')], shapes: [{ orig: y.m.from, dest: y.m.to, brush: 'green' }] });
  else say({ tone: 'hint', title: T('Hint'), lines: [y.lines[0], T('This piece moves.')], shapes: [{ orig: y.m.from, brush: 'blue' }] });
}

function depthOver(o) {
  const d = o.deep; o.phase = 'done'; o.busy = true;
  const st = Depth.state(app.data.profile, o.op.id); const c = Depth.count(d.tree, st); const ready = Depth.ready(d.tree, st);
  const cs = Course.state(app.data.profile); cs.deep = cs.deep || {};
  if (ready >= 0.5) cs.deep[o.op.id] = true;
  stageDone(); setStatus(T('Run finished'));
  sound(d.asked && d.right === d.asked ? 'right' : 'move');
  document.body.classList.add('settled');
  const over = dailyDone('opening');
  const left = d.under && !Depth.target(d.tree, st, () => 0.5, d.under);
  say({ tone: d.right === d.asked && !d.lost ? 'good' : 'info', title: T`${d.right} of ${d.asked} right at once`,
    lines: [T`You have met ${c.met} of ${c.all} positions and know ${c.known}. Two times right in a row counts as known.`, ready >= 0.01 ? T`Ready for ${Math.round(ready * 100)} in 100 games up to move four.` : '', over ? dailyOver() : ''],
    actions: [left ? null : { label: T('Next run'), primary: true, fn: () => nextDepthRun(o) }, { label: T('Back to this opening'), primary: Boolean(left), fn: () => { location.hash = `opening-${o.op.id}`; } }].filter(Boolean) });
}
