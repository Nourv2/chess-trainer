// They play something strange: how to answer a move that is not in the book.

import { NAME, moveFacts, scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import { setStatus, syncBoard } from '../board/board.js';
import { clearLog, lock, say, setShapes } from '../coach/log.js';
import { moveSound, sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, side, sleep } from '../core/util.js';
import { engineDown } from '../game/loop.js';
import { setMode } from '../learn/review.js';
import { afterOpening, stageDone } from './page.js';
import { refreshChrome, showView } from '../router.js';

// Training for the moves that are in no book. The opponent plays an odd move somewhere in the opening; the learner
// asks three questions and answers on the board. The engine judges the answer, so any good move counts.
const THREE = [T('What does it attack?'), T('What did it leave unguarded?'), T('If neither: which move of my plan comes next?')];

export function startSurprise(id) {
  const op = Course.opening(id); if (!op) return;
  location.hash = 'play'; showView('board');
  setMode('review'); // first: it banks a rush that is still running
  app.review = null; app.replay = null;
  app.opening = { op, lib: true, sur: { n: 0, right: 0, kinds: ['threat', 'chance', 'quiet', 'threat', 'quiet'].sort(() => Math.random() - 0.5) }, queue: [0], k: 0, phase: 'load', chess: new Chess(), busy: true, sans: [], i: 0 };
  refreshChrome(); clearLog(); $('verdict').replaceChildren();
  app.orientation = side(op.side); $('top-name').textContent = op.short;
  setShapes([], []); syncBoard();
  nextSurprise();
}

// One odd move: legal, not in the opening's lines, and not so bad that any answer wins.
async function findSurprise(op, want) {
  const pool = op.lines.filter((l) => l.kind !== 'trap');
  let spare = null;
  for (let tries = 0; tries < 7; tries++) {
    const sans = Course.lineMoves(pool[Math.floor(Math.random() * pool.length)]);
    const mineFirst = op.side === 'w' ? 1 : 0; // their turns are the odd plies for White, the even ones for Black
    const turns = sans.map((_, i) => i).filter((i) => i % 2 === mineFirst && i >= 3 && i <= 13);
    if (!turns.length) continue;
    const at = turns[Math.floor(Math.random() * turns.length)];
    const before = sans.slice(0, at); const c = new Chess(); for (const s of before) c.move(s);
    const fen = c.fen(); const book = new Set(Course.bookChoices(op, before).map((b) => b.san));
    const res = await app.engine.search(fen, { depth: 8, multipv: 14 });
    const top = winPct(scoreToCp(res.lines[0].score));
    const near = res.lines.filter((l) => { const drop = top - winPct(scoreToCp(l.score)); return drop <= 25 && drop >= 1; }).map((l) => l.uci);
    const odd = c.moves({ verbose: true }).filter((m) => !book.has(m.san) && !m.promotion).map((m) => m.from + m.to);
    const cands = [...near, ...odd.sort(() => Math.random() - 0.5).slice(0, 10)].filter((u, i, a) => odd.includes(u) && a.indexOf(u) === i).sort(() => Math.random() - 0.5);
    for (const uci of cands) {
      const f = moveFacts(fen, uci); if (!f) continue;
      const w = Coach.whatChanged(f);
      const kind = w.hasThreat ? 'threat' : w.hasChance ? 'chance' : 'quiet';
      const hit = { before, fen, uci, san: f.san, kind, w };
      if (kind === want) return hit;
      spare = spare || hit;
    }
  }
  return spare;
}

export async function nextSurprise() {
  const o = app.opening; if (!o || !o.sur) return;
  if (o.sur.n >= Course.SURPRISE_ROUND) { surpriseOver(o); return; }
  const token = {}; Object.assign(o, { token, phase: 'load', busy: true, misses: 0 });
  setStatus(T`Strange move ${o.sur.n + 1} of ${Course.SURPRISE_ROUND}`);
  let hit;
  try { hit = await findSurprise(o.op, o.sur.kinds[o.sur.n]); } catch { engineDown(); return; }
  if (app.opening !== o || o.token !== token) return;
  if (!hit) { say({ tone: 'bad', lines: [T('I could not find a position this time. Try again.')] }); return; }
  o.hit = hit; o.chess = new Chess(); for (const s of hit.before) o.chess.move(s);
  clearLog(); setShapes([], []); syncBoard();
  await sleep(700);
  if (app.opening !== o || o.token !== token) return;
  const m = o.chess.move({ from: hit.uci.slice(0, 2), to: hit.uci.slice(2, 4) }); moveSound(m, false);
  o.fen = o.chess.fen(); o.res = null;
  setShapes([{ orig: m.from, dest: m.to, brush: 'paleBlue' }]);
  o.phase = 'play'; o.busy = false; syncBoard();
  setStatus(T`Strange move ${o.sur.n + 1} of ${Course.SURPRISE_ROUND}: your answer`);
  say({ tone: 'quiz', title: T`They play ${m.san}. It is in none of your lines`, lines: [...THREE.map((q, i) => `${i + 1}. ${q}`), T('Then play your answer on the board. Any good move counts.')] });
  try { const res = await app.engine.search(o.fen, { depth: 12, multipv: 5 }); if (app.opening === o && o.token === token) o.res = res; } catch { /* asked again with the answer */ }
}

export async function onSurpriseMove(mv) {
  const o = app.opening; const token = o.token;
  if (o.phase !== 'play' || o.busy) { syncBoard(); return; }
  let m; try { m = new Chess(o.fen).move(mv); } catch { m = null; }
  if (!m) { syncBoard(); return; }
  const uci = m.from + m.to + (m.promotion || '');
  o.busy = true; o.chess.move(m.san); moveSound(m); syncBoard(); setStatus(T('Checking your move'));
  let drop = 0; let mated = false;
  try {
    if (!o.res) o.res = await app.engine.search(o.fen, { depth: 12, multipv: 5 });
    let l = o.res.lines.find((x) => x.uci === uci);
    if (!l && !m.san.endsWith('#')) l = (await app.engine.search(o.fen, { depth: 12, searchmoves: [uci] })).lines[0];
    drop = l ? winPct(scoreToCp(o.res.lines[0].score)) - winPct(scoreToCp(l.score)) : 0;
    mated = Boolean(l && l.score.mate === -1);
  } catch { engineDown(); return; }
  if (app.opening !== o || o.token !== token) return;
  const best = new Chess(o.fen).move({ from: o.res.lines[0].uci.slice(0, 2), to: o.res.lines[0].uci.slice(2, 4), promotion: o.res.lines[0].uci[4] });
  const about = o.hit.kind === 'quiet' ? [T('Their move attacks nothing and leaves nothing loose, so you carry on with your plan.')] : o.hit.w.lines.slice(0, 2);
  if (drop <= 7) {
    if (!o.misses) o.sur.right += 1;
    o.sur.n += 1; o.phase = 'done'; sound('right');
    setShapes([{ orig: m.from, dest: m.to, brush: 'green' }]);
    setStatus(T`${o.sur.right} of ${o.sur.n} right first time`);
    say({ tone: 'good', title: T`${m.san}: good answer`, lines: [...about, ...(best.san !== m.san && drop > 2 ? [T`${best.san} is a little stronger still.`] : [])], shapes: o.hit.w.shapes.slice(1), actions: [nextSurpriseButton(o)] });
    return;
  }
  o.misses += 1; sound('wrong');
  const f = moveFacts(o.fen, uci); const h = f && f.myHangAfter[0];
  const same = h && o.hit.w.shapes.some((x) => x.brush === 'red' && x.dest === h.square); // the threat was there already
  const cost = same && !mated ? T`${m.san} does not deal with their threat.` : mated ? T`${m.san} lets them give checkmate.` : h ? T`${m.san} leaves something loose: their ${NAME[h.taker.type]} on ${h.taker.square} can take your ${NAME[h.type]} on ${h.square}.` : T`${m.san} gives them too much.`;
  o.chess = new Chess(o.fen); syncBoard();
  if (o.misses >= 2) {
    o.phase = 'done'; o.sur.n += 1;
    setStatus(T`${o.sur.right} of ${o.sur.n} right first time`);
    say({ tone: 'bad', title: T`The answer was ${best.san}`, lines: [cost, ...about], shapes: [{ orig: best.from, dest: best.to, brush: 'green' }], actions: [nextSurpriseButton(o)] });
    return;
  }
  o.busy = false; syncBoard(); setStatus(T('Try once more'));
  say({ tone: 'bad', title: T`Not ${m.san}`, lines: [cost, ...about, T('Try once more.')], shapes: h ? [{ orig: h.taker.square, dest: h.square, brush: 'red' }] : o.hit.w.shapes });
}

const nextSurpriseButton = (o) => ({ label: o.sur.n >= Course.SURPRISE_ROUND ? T('See how you did') : T('Next strange move'), primary: true, fn: (b, row) => { if (row) lock(row); nextSurprise(); } });

function surpriseOver(o) {
  o.phase = 'done'; o.busy = true;
  const c = Course.state(app.data.profile); c.surprise = c.surprise || {};
  c.surprise[o.op.id] = Math.max(c.surprise[o.op.id] || 0, o.sur.right);
  const ok = o.sur.right >= Course.SURPRISE_NEED;
  if (ok) stageDone(); else app.store.save('profile');
  sound(ok ? 'right' : 'wrong'); setStatus(T('Round finished'));
  const again = { label: T('Another round'), primary: !ok, fn: () => startSurprise(o.op.id) };
  say({ tone: ok ? 'good' : 'hint', title: T`${o.sur.right} of ${Course.SURPRISE_ROUND} right first time`,
    lines: [ok ? T('You do not need to know every move. The three questions carry you through the rest.') : T`${Course.SURPRISE_NEED} are needed. Ask all three questions before you touch a piece.`],
    actions: ok ? [...afterOpening(o.op), again] : [again, { label: T('Back to this opening'), fn: () => { location.hash = `opening-${o.op.id}`; } }] });
}
