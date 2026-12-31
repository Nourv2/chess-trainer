import assert from 'node:assert/strict';
import { Chess } from './sitejs/lib.js';
import * as P from './sitejs/lessons.js';
import * as Course from './sitejs/course.js';
import { SETS } from './sitejs/lessons-data.js';
const used = new Set();
for (const b of P.BANDS) for (const k of b.path) { const e = P.entry(k); assert.ok(e.title && P.GAPS[e.gap], k); assert.ok(!used.has(k), `twice: ${k}`); used.add(k); }
for (const l of P.LESSONS) assert.ok(used.has(l.id), `not on a path: ${l.id}`);
for (const s of Course.STEPS) assert.ok(used.has(`c:${s.id}`), `course step on no path: ${s.id}`);
for (const l of P.LESSONS) {
  for (const f of ['title', 'plain', 'spot', 'ask']) assert.ok(l[f], `${l.id}.${f}`);
  if (l.demo) { const c = new Chess(l.demo.fen); const m = l.demo.line.split(' '); assert.equal(m.length, l.demo.notes.length, l.id); for (const x of m) assert.ok(c.move(x), `${l.id} ${x}`); }
  const cs = P.cards(l); assert.ok(cs.length >= 3, `${l.id} ${cs.length}`);
  for (const c of cs) if (c.ask) { const g = new Chess(c.fen); assert.ok(c.prompt, c.id); if (c.ask === 'tap') for (const q of c.answers) assert.ok(g.get(q), `${c.id} ${q}`); else assert.ok(c.options.some((o) => o.value === c.right), c.id); if (c.mv) assert.ok(g.move({ from: c.mv.slice(0, 2), to: c.mv.slice(2, 4), promotion: c.mv[4] }), c.id); } else for (const u of c.only || [c.best]) { const g = new Chess(c.fen); assert.ok(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), `${c.id} ${u}`); assert.ok(c.prompt); if (c.only) assert.ok(c.why && c.hint, c.id); }
}
for (const l of P.LESSONS.filter((x) => x.gap === 'mate' && x.set && /1$|kiss/.test(x.set))) for (const c of P.cards(l)) { const g = new Chess(c.fen); g.move({ from: c.best.slice(0, 2), to: c.best.slice(2, 4), promotion: c.best[4] }); assert.ok(g.isCheckmate(), c.id); }
for (const p of Object.values(SETS).flat()) { const g = new Chess(p.fen); for (const u of p.line.split(' ')) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }
// the check-up: the gap that shows in the games comes first, and the path bends towards it
const game = (o) => ({ kind: 'import', plies: 40, result: 'win', tags: {}, freeOffered: 4, freeTaken: 4, mate1Offered: 0, mate1Taken: 0, peakWin: 95, habitsClean: true, ...o });
const mk = (list, level = 'b1') => ({ profile: { level }, games: { list } });
let d = mk([game({ habitsClean: false }), game({ habitsClean: false, tags: { hung_piece: 1 } }), game({ habitsClean: false })]);
const base = P.upcoming(d.profile).map((e) => e.key); assert.equal(base[0], 'c:count');
let c = P.checkup(d); assert.equal(c.weak[0], 'opening'); assert.equal(c.score.take, 0); assert.ok(c.strong.includes('take') && !c.strong.includes('threat'));
assert.equal(P.upcoming(d.profile)[0].key, 'rules'); assert.ok(P.upcoming(d.profile).findIndex((e) => e.key === 'c:italian') < base.indexOf('c:italian'));
assert.ok(P.upcoming(d.profile).findIndex((e) => e.key === 'c:italian') < P.upcoming(d.profile).findIndex((e) => e.key === 'c:italian10'));
// ten lessons make the next one due; getting better shows
for (let i = 0; i < 10; i++) { assert.equal(P.checkDue(d.profile), false); P.record(d.profile, P.entry('rules'), 4, 4); }
assert.ok(P.checkDue(d.profile)); d.games.list = [game({}), game({}), game({})]; c = P.checkup(d); assert.ok(c.better.includes('opening') && !c.weak.includes('opening') && !P.checkDue(d.profile));
// a weak point from a bracket below comes in; a lesson that failed stays open
d = mk([game({ tags: { hung_piece: 2 } }), game({ tags: { moved_defender: 2 } })], 'b2'); P.checkup(d); assert.ok(P.upcoming(d.profile).some((e) => e.key === 'c:save'));
P.record(d.profile, P.entry('meet'), 1, 5); assert.equal(P.isDone(P.entry('meet'), d.profile), false); P.record(d.profile, P.entry('meet'), 4, 5); assert.ok(P.isDone(P.entry('meet'), d.profile));
assert.deepEqual(P.examine(mk([])).weak, []);
console.log('lessons tests passed:', P.LESSONS.length, 'lessons,', P.LESSONS.reduce((a, l) => a + P.cards(l).length, 0), 'exercises');
{ // passing needs 80% without hints; a repeat brings new positions; a learned lesson comes back after 3 days, and a faded one reopens
  const DAY = 86400000; const t0 = Date.UTC(2026, 11, 1, 12); const pr = { level: 'b2' }; const e = P.entry('skewer'); const l = e.lesson;
  const a = P.cards(l, pr).map((c) => c.id); P.record(pr, e, 3, 5, t0); assert.equal(P.isDone(e, pr), false);
  const b = P.cards(l, pr).map((c) => c.id); assert.ok(b.every((x) => !a.includes(x)), 'new positions'); P.record(pr, e, 4, 5, t0 + 1000); assert.ok(P.isDone(e, pr));
  assert.equal(P.dueAgain(pr, t0 + 2 * DAY), null); const d = P.dueAgain(pr, t0 + 3 * DAY + 2000); assert.equal(d.key, 'skewer'); assert.equal(P.cards(l, pr, true).length, 3);
  P.recordAgain(pr, e, 3, 3, t0 + 3 * DAY + 3000); assert.equal(P.dueAgain(pr, t0 + 5 * DAY), null); assert.equal(P.dueAgain(pr, t0 + 14 * DAY).key, 'skewer');
  P.recordAgain(pr, e, 0, 3, t0 + 14 * DAY); assert.equal(P.isDone(e, pr), false);
  for (const [k, set] of Object.entries(SETS)) assert.ok(set.length >= ({ ep: 7, under: 6 }[k] || 12), k);
  // one slip a game is no longer called a weakness
  const one = P.examine(mk([game({ tags: { hung_piece: 1 } }), game({ tags: { hung_piece: 1 } }), game({ tags: { hung_piece: 1 } })])); assert.ok(!one.weak.includes('give'));
  const three = P.examine(mk([game({ tags: { hung_piece: 3 } }), game({ tags: { hung_piece: 2 } }), game({ tags: { hung_piece: 3 } })])); assert.ok(three.weak.includes('give'));
  console.log('passing, repeats and look-backs passed');
}
