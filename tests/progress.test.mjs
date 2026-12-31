import test from 'node:test'; import assert from 'node:assert/strict';
import * as P from './sitejs/progress.js'; import * as Tm from './sitejs/timing.js'; import * as O from './sitejs/playout.js'; import * as U from './sitejs/punish.js'; import { tidyProfile } from './sitejs/save.js'; import { Chess } from './sitejs/lib.js';
const DAY = 86400000; const now = Date.parse('2026-12-31T12:00:00');
const game = (d, o = {}) => ({ t: now - d * DAY, kind: 'free', result: 'win', plies: 60, blunders: 1, mistakes: 1, tags: { hung_piece: 1 }, ...o });
test('a week starts on Monday, also over New Year', () => { assert.equal(P.weekOf(now), '2026-12-28'); assert.equal(P.weekOf(Date.parse('2027-01-03T23:59:00')), '2026-12-28'); assert.equal(P.weekOf(Date.parse('2027-01-04T00:01:00')), '2027-01-04'); });
test('weeks are counted once and survive games falling off the list', () => {
  const p = {}; const list = [game(10), game(9), game(1)]; P.remember(p, list); P.remember(p, list);
  assert.deepEqual(P.weekly(p).map((w) => w.games), [2, 1]); P.remember(p, list.slice(1)); assert.deepEqual(P.weekly(p).map((w) => w.games), [2, 1]);
  P.remember(p, [], 712, now); assert.equal(P.weekly(p)[1].puzzle, 712); assert.equal(P.weekly(p)[1].games, 1);
  P.remember(p, [...list, game(0)]); assert.equal(P.weekly(p)[1].puzzle, 712); assert.equal(P.weekly(p)[1].games, 2); assert.equal(P.weekly(p)[1].slips, 2.7); });
test('short games and other kinds are left out', () => { const p = {}; P.remember(p, [game(1, { plies: 4 }), game(1, { kind: 'mini' })]); assert.equal(P.weekly(p).length, 0); });
test('trends need something to compare with, and more than chance', () => {
  const old = Array.from({ length: 8 }, (_, i) => game(30 - i, { tags: { hung_piece: 2, allowed_fork: 1 } })); const fresh = Array.from({ length: 8 }, (_, i) => game(8 - i, { tags: { hung_piece: 1, allowed_fork: 1, missed_mate: i % 2 } }));
  const t = P.trends([...old, ...fresh]); const by = Object.fromEntries(t.rows.map((r) => [r.tag, r.way])); assert.deepEqual(by, { hung_piece: 'better', allowed_fork: 'same', missed_mate: 'worse' });
  assert.equal(P.trends(fresh).rows[0].way, 'new'); assert.equal(P.trends([]).games, 0); });
test('losses', () => { const x = P.losses([game(3, { result: 'loss', tags: { hung_piece: 2 }, peakWin: 95 }), game(2, { result: 'loss', tags: { hung_piece: 1, allowed_mate: 1 } }), game(1)]); assert.equal(x.games, 2); assert.equal(x.thrown, 1); assert.deepEqual(x.rows[0], { tag: 'hung_piece', times: 3, games: 2 }); });
test('ratings: one a day, in order, nonsense refused', () => { const p = {}; P.noteRating(p, now, 700); P.noteRating(p, now + 3600e3, 710); P.noteRating(p, now, 690); P.noteRating(p, now - 2 * DAY, 640); P.noteRating(p, NaN, 700); P.noteRating(p, now, 0); assert.deepEqual(p.ratings.map((x) => x[1]), [640, 710]); });
test('clocks in the text become seconds per move', () => {
  const t = '[TimeControl "600+5"]\n\n1. e4 {[%clk 0:10:00]} e5 {[%clk 0:09:58.5]} 2. Nf3 {[%clk 0:09:50]} Nc6 {[%clk 0:09:40]}';
  assert.deepEqual(Tm.spentPerMove(t, 4), [5000, 6500, 15000, 23500]); assert.equal(Tm.spentPerMove(t, 5), null); assert.equal(Tm.spentPerMove('1. e4 e5', 2), null); });
test('hurried slips and long thinks', () => {
  const r = (ply, cls, ms, gap = 3) => ({ ply, san: 'Nf3', cls, ms, gap }); const recs = [r(1, 'best', 1000), r(3, 'blunder', 1000), ...[11, 13, 15, 17, 19].map((p) => r(p, 'good', 9000)), r(21, 'blunder', 2000), r(23, 'mistake', 30000), r(25, 'best', 40000), r(27, 'best', 40000, 30)];
  const t = Tm.timing(recs); assert.equal(t.slips, 2); assert.deepEqual(t.hurried.map((x) => x.ply), [21]); assert.deepEqual(t.idle.map((x) => x.ply), [25]); assert.equal(t.thought, 1); assert.equal(Tm.timing(recs.slice(0, 5)), null);
  assert.equal(Tm.habit([{ time: t }]), null); assert.equal(Tm.habit([{ time: { ...t, slips: 4, hurried: [1, 2] } }, { time: t }]).kind, 'hurry'); });
test('what counts as won back', () => { assert.equal(O.goalFrom(90).kind, 'win'); assert.equal(O.goalFrom(50).kind, 'hold'); assert.ok(O.reached(O.goalFrom(90), 'win', 0)); assert.ok(!O.reached(O.goalFrom(90), 'loss', 0)); assert.ok(O.reached(O.goalFrom(50), 'draw', 45)); assert.ok(!O.reached(O.goalFrom(90), 'draw', 70)); });
test('the next mistake to win back', () => { const c = [{ id: 'a', made: 1 }, { id: 'b', made: 2 }, { id: 'c', made: 3, out: { n: 1, won: 1, t: 5 } }]; assert.equal(O.nextCard(c).id, 'b'); O.noteTry(c[1], false, 9); assert.equal(O.nextCard(c).id, 'a'); O.noteTry(c[0], true, 10); assert.equal(O.nextCard(c, 'b').id, 'b'); O.noteTry(c[1], true); O.noteTry(c[1], false); assert.equal(O.nextCard(c), null); assert.equal(O.standing(c).won, 3); });
test('every beginner mistake is a legal line with the right side to punish it', () => { const ids = new Set(); for (const x of U.ITEMS) { assert.ok(!ids.has(x.id)); ids.add(x.id); assert.ok(U.THEMES[x.theme]); const at = U.position(x); const c = new Chess(at.before); assert.notEqual(c.turn(), at.you); c.move({ from: at.uci.slice(0, 2), to: at.uci.slice(2, 4) }); assert.equal(c.turn(), at.you); assert.ok(!c.isGameOver()); } });
test('the set goes through everything before it repeats', () => { const p = {}; const seen = new Set(); let last = null; for (let i = 0; i < U.ITEMS.length; i++) { const x = U.next(p, last); seen.add(x.id); U.note(p, x.id, true, i + 1); last = x.id; } assert.equal(seen.size, U.ITEMS.length); assert.equal(U.won(p), U.ITEMS.length); assert.ok(U.next(p)); assert.equal(U.next(p, null, 'king').theme, 'king'); });
test('damaged saves are put right', () => { const p = tidyProfile({ weeks: [], punish: 3, daily: 'x', ratings: {}, settings: {} }); for (const k of ['weeks', 'punish', 'daily', 'ratings']) assert.ok(!(k in p)); });
