// Learning an opening line by line: watch it, then play it from memory.

import { NAME, moveFacts } from '../../analysis.js';
import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import { setStatus, syncBoard } from '../board/board.js';
import { clearLog, lock, say, setShapes } from '../coach/log.js';
import { moveSound, sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, el, side, sleep } from '../core/util.js';
import { coursePassed } from '../learn/course-run.js';
import { nextStep, runNextStep } from '../learn/next-step.js';
import { setMode } from '../learn/review.js';
import { depthHint, onDepthMove } from './depth-run.js';
import { afterOpening, numberedText, stageDone } from './page.js';
import { onSurpriseMove } from './surprise.js';
import { refreshChrome, showView } from '../router.js';

// The opening is taught one line at a time: watch it once with the reason for every move, then play it from
// memory against the book. A line counts when it is played through without a slip.

export function startOpening(id, opts = {}) {
  const op = Course.opening(id);
  if (!op) return;
  const got = Course.state(app.data.profile).openings[id] || {};
  const own = Course.courseLines(op);
  const all = opts.lines || (own.length ? own : op.lines);
  const todo = all.filter((l) => !got[l.id]);
  location.hash = 'play'; showView('board');
  setMode('review'); // first: it banks a rush that is still running
  app.review = null; app.replay = null;
  app.opening = { op, lib: Boolean(opts.lib), queue: todo.length ? todo : all.slice(), k: 0 };
  refreshChrome();
  clearLog(); $('verdict').replaceChildren();
  app.orientation = side(op.side);
  $('top-name').textContent = op.short;
  if (!opts.lib && !Object.keys(got).length) app.opening.intro = [op.why, T('First you watch a line, with the one reason for every move. Then you play it yourself, from memory.')];
  watchLine();
}

const plyLabel = (i, san) => `${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '...'} ${san}`;

// How much of a line is only the way to the point where it differs: those moves are played for him.
const sharedStart = (line) => (line.kind === 'main' || !line.start ? 0 : line.start - 1);

export async function watchLine() {
  const o = app.opening;
  if (!o) return;
  const line = o.queue[o.k];
  const token = {};
  Object.assign(o, { line, sans: Course.lineMoves(line), phase: 'watch', slips: 0, misses: 0, i: 0, chess: new Chess(), busy: false, token });
  setStatus(T`Line ${o.k + 1} of ${o.queue.length}: watch`);
  clearLog();
  setShapes([], []); syncBoard();
  const box = say({
    title: `${o.op.short}: ${line.title.charAt(0).toLowerCase()}${line.title.slice(1)}`, lines: [...(o.intro || []), T('Watch it once. Every move has one reason.')],
    actions: [{ label: T('My turn: play it from memory'), primary: true, fn: (b, row) => { lock(row); playLine(); } }],
  });
  o.intro = null;
  const skip = sharedStart(line);
  if (skip) box.append(el('p', 'theirs', T`The start is the same as in your main line: ${numberedText(o.sans.slice(0, skip))}`));
  for (let i = 0; i < o.sans.length; i++) {
    await sleep(i < skip ? 380 : (i ? 2000 : 1000) * app.demoPace);
    if (app.opening !== o || o.token !== token) return;
    let m;
    try { m = o.chess.move(o.sans[i]); } catch { return; }
    const mine = m.color === o.op.side;
    moveSound(m, mine);
    o.i = i + 1;
    syncBoard();
    setShapes([{ orig: m.from, dest: m.to, brush: mine ? 'green' : 'paleBlue' }]);
    if (i < skip) continue;
    box.append(el('p', mine ? 'mine' : 'theirs', `${plyLabel(i, m.san)}  ${line.notes[i]}`));
    const log = $('log'); log.scrollTop = log.scrollHeight;
  }
  setStatus(T`Line ${o.k + 1} of ${o.queue.length}: your turn next`);
}

export function playLine() {
  const o = app.opening;
  if (!o) return;
  Object.assign(o, { token: {}, phase: 'play', slips: 0, misses: 0, i: 0, chess: new Chess(), busy: false });
  clearLog(); // from memory: the reasons are off the screen
  setShapes([], []);
  say({
    tone: 'quiz', title: `${o.warm ? T`Warm-up: ${o.op.short}, ` : T('Your turn: ')}${o.line.title.charAt(0).toLowerCase()}${o.line.title.slice(1)}`,
    lines: [o.warm ? T`You learned this line. Play ${o.op.side === 'w' ? T('White') : T('Black')}'s moves from memory; I play the other side.`
      : T`Play ${o.op.side === 'w' ? T('White') : T('Black')}'s moves from memory; I play the other side. After a slip you get the reason and try again. A hint counts as a slip too. The line is learned when you get through it without one.`],
  });
  const skip = o.warm ? 0 : sharedStart(o.line);
  for (; o.i < skip; o.i++) o.chess.move(o.sans[o.i]);
  if (o.chess.turn() !== o.op.side) theirBookMove(o); else { syncBoard(); setStatus(T('Your move')); }
}

async function theirBookMove(o) {
  o.busy = true;
  syncBoard();
  setStatus(T('Their move'));
  await sleep(700);
  if (app.opening !== o || o.phase !== 'play') return;
  let m;
  try { m = o.chess.move(o.sans[o.i]); } catch { return; }
  moveSound(m, false);
  const fork = !o.warm && o.i === o.line.start - 1 && o.line.kind !== 'main';
  say({ lines: [T`They play ${m.san}. ${fork ? T('This is where it differs from your main line.') : o.line.notes[o.i]}`] });
  o.i += 1; o.busy = false;
  setShapes([], []);
  syncBoard();
  if (o.i >= o.sans.length) lineDone(o); else setStatus(T('Your move'));
}

export async function onOpeningMove(mv) {
  const o = app.opening;
  if (o && o.sur) { onSurpriseMove(mv); return; }
  if (o && o.deep) { onDepthMove(mv); return; }
  if (!o || o.phase !== 'play' || o.busy || o.chess.turn() !== o.op.side) { syncBoard(); return; }
  const want = o.sans[o.i];
  const bare = (s) => s.replace(/[+#]/g, '');
  let m = null;
  try { m = new Chess(o.chess.fen()).move(mv); } catch { m = null; }
  if (!m) { syncBoard(); return; }
  const note = o.line.notes[o.i];
  if (bare(m.san) !== bare(want)) {
    o.slips += 1; o.misses += 1;
    sound('wrong');
    syncBoard();
    if (o.misses >= 2) {
      const right = new Chess(o.chess.fen()).move(want);
      say({ tone: 'bad', title: T`Not ${m.san}`, lines: [T`The move here is ${want}.`, note, T('Play it.')], shapes: [{ orig: right.from, dest: right.to, brush: 'green' }] });
    } else {
      // Say what is true of the move he played: it comes later in the line, it loses something, or it is simply another move.
      const later = o.sans.slice(o.i + 1).some((x, k) => k % 2 === 1 && bare(x) === bare(m.san));
      const f = moveFacts(o.chess.fen(), mv);
      const h = f && f.myHangAfter[0];
      const about = later ? T`${m.san} does come in this line, but later. This move first.`
        : h ? T`${m.san} loses material here: their ${NAME[h.taker.type]} on ${h.taker.square} can take your ${NAME[h.type]} on ${h.square}.`
          : T`${m.san} is not the move of this line.`;
      say({ tone: 'bad', title: later ? T`${m.san}: not yet` : T`Not ${m.san} here`, lines: [about, T`The reason for the move here: ${note}`, T('Try again.')], shapes: h ? [{ orig: h.taker.square, dest: h.square, brush: 'red' }] : [] });
    }
    return;
  }
  o.chess.move(mv);
  moveSound(m);
  o.misses = 0; o.i += 1;
  setShapes([{ orig: m.from, dest: m.to, brush: 'green' }]);
  syncBoard();
  say({ tone: 'good', title: T`${m.san}: right`, lines: [note] });
  if (o.i >= o.sans.length) { lineDone(o); return; }
  theirBookMove(o);
}

export function openingHint(reveal) {
  const o = app.opening;
  if (!o || o.phase !== 'play' || o.busy) return;
  if (o.deep) { depthHint(o, reveal); return; }
  if (o.sur) {
    o.misses = Math.max(o.misses, 1);
    const u = reveal && o.res ? o.res.lines[0].uci : null;
    say({ tone: 'hint', title: u ? T('One good answer') : T('What their move does'), lines: o.hit.kind === 'quiet' ? [T('It attacks nothing and leaves nothing loose. Which piece of yours is still at home?')] : o.hit.w.lines, shapes: u ? [{ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'green' }] : o.hit.w.shapes });
    return;
  }
  o.slips += 1;
  const want = o.sans[o.i];
  if (reveal) {
    const right = new Chess(o.chess.fen()).move(want);
    say({ tone: 'hint', title: T`The move is ${want}`, lines: [o.line.notes[o.i], T('Play it. Using the answer counts as a slip, so this line will come round once more.')], shapes: [{ orig: right.from, dest: right.to, brush: 'green' }] });
  } else {
    say({ tone: 'hint', title: T('The reason for the move here'), lines: [o.line.notes[o.i], T('A hint counts as a slip, so this line will come round once more.')] });
  }
}

function lineDone(o) {
  o.phase = 'done';
  setStatus(T('Line finished'));
  const clean = o.slips === 0;
  if (o.warm) {
    const c = Course.state(app.data.profile);
    c.warm.line = true;
    if (clean) Course.seenLine(app.data.profile, o.op.id, o.line.id); // a line that had faded is not marked seen, so it is asked again tomorrow
    app.store.save('profile');
    sound(clean ? 'right' : 'wrong');
    say({
      tone: clean ? 'good' : 'hint', title: clean ? T('Still there: no slip') : T`It had faded: ${o.slips} slip${o.slips === 1 ? '' : 's'}`,
      lines: [clean ? T('That line is safe for now. Another one comes round tomorrow.') : T('That is what the warm-up is for. This line comes back tomorrow.'), T('If they play a move that is in none of your lines: look at what it attacks, then carry on with the three rules: centre, develop, castle.')],
      actions: [{ label: T`Next: ${nextStep().label}`, primary: true, fn: runNextStep }, { label: T('This line again'), fn: (b, row) => { lock(row); o.warm = false; playLine(); } }],
    });
    return;
  }
  const before = Course.current(app.data.profile);
  if (clean) { Course.recordLine(app.data.profile, o.op.id, o.line.id); stageDone(); }
  const more = o.k + 1 < o.queue.length;
  const again = { label: clean ? T('This line again') : T('Again from memory'), primary: !clean, fn: (b, row) => { lock(row); playLine(); } };
  const watch = { label: T('Watch it again'), fn: (b, row) => { lock(row); watchLine(); } };
  sound(clean ? 'right' : 'wrong');
  say({
    tone: clean ? 'good' : 'hint',
    title: clean ? T('Line learned: no slip') : T`${o.slips} slip${o.slips === 1 ? '' : 's'}: once more`,
    lines: [clean ? T('You played it from memory, move for move.') : T('A line counts when you get through it without a slip. Same line again.')],
    actions: clean
      ? [more ? { label: T('Next line'), primary: true, fn: (b, row) => { lock(row); o.k += 1; watchLine(); } } : o.lib ? null : { label: T`Next: ${nextStep().label}`, primary: true, fn: runNextStep }, ...(o.lib && !more ? afterOpening(o.op) : []), again].filter(Boolean)
      : [again, watch],
  });
  if (clean) coursePassed(before, [T`You know all ${Course.courseLines(o.op).length} lines from memory.`]);
}
