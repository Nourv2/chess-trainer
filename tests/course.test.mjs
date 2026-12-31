import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import * as Course from './sitejs/course.js';
import * as Plan from './sitejs/plan.js';
import { THEMES, PUZZLES } from './sitejs/puzzles.js';

// every line is legal chess, ends with the learner fully in the game, and has a reason for every move
for (const op of Course.REPERTOIRE) {
  assert.ok(['w', 'b'].includes(op.side) && op.lines.length >= 2, op.id);
  for (const line of op.lines) {
    const c = new Chess(); const sans = Course.lineMoves(line);
    assert.equal(line.notes.length, sans.length, `${op.id}/${line.id}: a note for every move`);
    sans.forEach((san, i) => { const m = c.move(san); assert.equal(m.san, san, `${op.id}/${line.id} move ${i + 1}: written as chess.js writes it`); assert.ok(line.notes[i].length > 8); });
    const mine = c.history({ verbose: true }).filter((m) => m.color === op.side);
    console.log(`${op.id}/${line.id}: ${sans.length} plies, ${mine.length} of them the learner's, castled: ${mine.some((m) => m.isKingsideCastle())}`);
    // notes on the learner's moves never start with "They", and notes on the opponent's never tell him to do something
    sans.forEach((san, i) => { const his = (i % 2 === 0) === (op.side === 'w'); if (his) assert.ok(!/^They /.test(line.notes[i]), `${op.id}/${line.id} ${san}: ${line.notes[i]}`); });
  }
}
// the book: follows any line that still fits, and gives up once the game has left all of them
const it = Course.opening('italian');
assert.equal(Course.bookMove(it, []), 'e4');
assert.equal(Course.bookMove(it, ['e4']), 'e5');
const third = new Set(); for (let i = 0; i < 60; i++) third.add(Course.bookMove(it, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']));
assert.deepEqual([...third].sort(), ['Bc5', 'Be7', 'Nd4', 'Nf6']);
assert.equal(Course.bookMove(it, ['e4', 'c5']), null);
assert.deepEqual(Course.bookChoices(it, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4']).map((c) => c.san), ['Nxd4']);
assert.equal(Course.bookChoices(it, ['d4']).length, 0);
// the steps point at things that exist
for (const s of Course.STEPS) {
  if (s.type === 'theme') assert.ok(THEMES[s.ref] && PUZZLES.filter((p) => p.theme === s.ref).length >= 20, `${s.id}: enough puzzles`);
  if (s.type === 'drill') assert.ok(Plan.DRILLS.some((d) => d.id === s.ref), s.id);
  if (s.type === 'opening') assert.ok(Course.opening(s.ref), s.id);
  if (s.type === 'mini') assert.ok(s.ref === 'safe' || Course.opening(s.ref), s.id);
}
assert.equal(new Set(Course.STEPS.map((s) => s.id)).size, Course.STEPS.length);
// progress: one step at a time
const p = { drills: {} };
assert.equal(Course.current(p).id, 'free');
for (let i = 0; i < 7; i++) Course.recordTheme(p, 'free', true);
assert.equal(Course.current(p).id, 'free', 'seven right is not yet eight');
Course.recordTheme(p, 'free', false); Course.recordTheme(p, 'free', true);
assert.equal(Course.standing(Course.STEPS[0], p).text, '8 of your last 9 first try');
assert.equal(Course.current(p).id, 'save');
for (let i = 0; i < 10; i++) Course.recordTheme(p, 'save', i % 2 === 0);
assert.equal(Course.current(p).id, 'save', 'five of ten is not enough');
for (let i = 0; i < 10; i++) Course.recordTheme(p, 'save', true);
for (let i = 0; i < 8; i++) Course.recordTheme(p, 'count', true);
assert.equal(Course.current(p).id, 'safe10');
Course.recordMini(p, 'safe'); assert.equal(Course.current(p).id, 'safe10');
Course.recordMini(p, 'safe'); assert.equal(Course.current(p).id, 'mate1');
for (let i = 0; i < 8; i++) Course.recordTheme(p, 'mate1', true);
assert.equal(Course.current(p).id, 'defend', 'stopping a checkmate has its own step');
for (let i = 0; i < 8; i++) Course.recordTheme(p, 'defend', true);
p.drills.rr = 1; p.drills.kq = 1;
assert.equal(Course.current(p).id, 'italian');
Course.recordLine(p, 'italian', 'piano'); Course.recordLine(p, 'italian', 'two-knights');
assert.equal(Course.standing(Course.STEPS.find((s) => s.id === 'italian'), p).text, '2 of 3 lines from memory');
Course.recordLine(p, 'italian', 'shilling');
assert.equal(Course.current(p).id, 'italian10');
Course.state(p).skip.italian10 = true;
assert.equal(Course.current(p).id, 'e5');
for (const s of Course.STEPS) Course.state(p).skip[s.id] = true;
assert.equal(Course.current(p), null);
// a passed step stays passed, however a later warm-up goes
const q = { drills: {} };
for (let i = 0; i < 8; i++) Course.recordTheme(q, 'free', true);
assert.equal(Course.current(q).id, 'save');
for (let i = 0; i < 6; i++) Course.recordTheme(q, 'free', false);
assert.equal(Course.current(q).id, 'save', 'passed stays passed');
// the warm-up: nothing on the day a step is passed; it is due the next day; right answers push it further away, a miss brings it back
const DAY = 86400000; const t0 = Date.now();
assert.equal(Course.warmupLeft(q, t0), null, 'not on the same day');
let w = Course.warmupLeft(q, t0 + DAY);
assert.deepEqual(w.themes, ['free']); assert.equal(w.line, null);
Course.recordWarm(q, 'free', true, t0 + DAY);
Course.state(q).warm.puzzles = true;
assert.equal(Course.warmupLeft(q, t0 + DAY), null, 'once a day');
assert.equal(Course.warmupLeft(q, t0 + 2 * DAY), null, 'solved: it waits three days');
assert.deepEqual(Course.warmupLeft(q, t0 + 4 * DAY).themes, ['free']);
Course.recordWarm(q, 'free', false, t0 + 4 * DAY);
assert.deepEqual(Course.warmupLeft(q, t0 + 5 * DAY).themes, ['free'], 'missed: back the next day');
// a learned opening line comes round too, the one seen longest ago first
Course.recordLine(q, 'italian', 'piano'); Course.state(q).lineSeen['italian/piano'] = t0;
Course.recordLine(q, 'italian', 'shilling'); Course.state(q).lineSeen['italian/shilling'] = t0 + DAY;
assert.deepEqual(Course.warmupLeft(q, t0 + 6 * DAY).line, { op: 'italian', line: 'piano' });
Course.seenLine(q, 'italian', 'piano', t0 + 6 * DAY);
assert.deepEqual(Course.warmup(q, t0 + 7 * DAY).line, { op: 'italian', line: 'shilling' });
// staying in the book
assert.ok(Course.inBook(it, ['e4', 'e5', 'Nf3'])); assert.ok(!Course.inBook(it, ['e4', 'e5', 'Nf3', 'a6']));
assert.ok(Course.inBook(it, Course.lineMoves(it.lines[0])));
console.log('steps:', Course.STEPS.map((s) => s.id).join(' '));
// the library: every line legal, a note on every move, his notes never start with "They", ids unique
{
  let n = 0; const ids = new Set();
  for (const op of Course.LIBRARY) {
    assert.ok(!ids.has(op.id)); ids.add(op.id); assert.equal(op.lines.filter((l) => l.kind === 'main').length, 1, op.id); assert.ok(op.plan.length >= 3 && op.next && op.why && op.lines.length >= 3, op.id);
    assert.equal(new Set(op.lines.map((l) => l.id)).size, op.lines.length, op.id);
    for (const l of op.lines) {
      const c = new Chess(); const m = Course.lineMoves(l); assert.equal(m.length, l.notes.length);
      m.forEach((s, i) => { const x = c.move(s); assert.equal(x.san, s, `${op.id}/${l.id} ${i}`); assert.ok(l.notes[i], `${op.id}/${l.id}: ${m.slice(0, i + 1).join(' ')}`); if (x.color === op.side) assert.ok(!/^They /.test(l.notes[i]), `${op.id}/${l.id} ${s}: ${l.notes[i]}`); n++; });
      const own = m.length - l.start; assert.ok(own >= 1);
    }
  }
  // choices: one replaces, few keeps one for each situation, and the course gives way
  const d = {}; Course.choice(d).mode = 'few'; for (const x of ['london', 'caro', 'slav', 'catalan']) Course.togglePick(d, x);
  assert.deepEqual(Course.choice(d).picks, ['caro', 'slav', 'catalan']);
  assert.ok(Course.standing(Course.STEPS.find((s) => s.id === 'italian'), d).done && !Course.state(d).passed.italian);
  Course.togglePick(d, 'catalan'); assert.ok(!Course.standing(Course.STEPS.find((s) => s.id === 'italian'), d).done, 'the default comes back');
  Course.choice(d).mode = 'one'; Course.togglePick(d, 'ruy'); assert.deepEqual(Course.choice(d).picks, ['ruy']); assert.equal(Course.nextOpening(d).stage.type, 'plan');
  Course.choice(d).mode = 'all'; const first = Course.nextOpening(d).op; assert.equal(first.level, 1);
  const tr = Course.trace(['d4', 'd5', 'Bf4', 'Nf6', 'Nc3'], 'w'); assert.equal(tr.op.id, 'london'); assert.equal(tr.left, 'you'); assert.equal(tr.ply, 4);
  console.log('library:', Course.LIBRARY.length, 'openings,', n, 'moves with a note');
}
console.log('course tests passed');
