import assert from 'node:assert/strict';
import { Chess } from './sitejs/lib.js';
import * as Teach from './sitejs/teach.js';
import * as Openings from './sitejs/openings.js';
import * as Plan from './sitejs/plan.js';
import { chooseMove, BOTS } from './sitejs/bots.js';
const log = (...a) => console.log(...a);

// ---- reading a pasted game
{
  const pgn = `[Event "Live Chess"]\n[White "Nour"]\n[Black "SomeGuy"]\n[Result "0-1"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]} 2. Nf3 Nc6 3. Bc4 Nf6 (3... Bc5 4. c3) 4. Ng5 d5 $1 5. exd5 Nxd5?! 6. Nxf7 0-1`;
  const g = Teach.parseGame(pgn);
  log('pgn', g.ok, g.moves && g.moves.join(' '), g.headers);
  assert.ok(g.ok); assert.equal(g.moves.length, 11); assert.equal(g.headers.black, 'SomeGuy'); assert.equal(g.headers.result, '0-1');
  const plain = Teach.parseGame('1. d4 d5 2. c4 e6 3. Nc3 Nf6');
  assert.ok(plain.ok); assert.equal(plain.moves.length, 6); assert.ok(plain.startFen.startsWith('rnbqkbnr/pppppppp'));
  const bare = Teach.parseGame('e4 e5 Nf3 Nc6');
  log('bare moves', bare.ok, bare.moves);
  assert.equal(Teach.parseGame('hello there').ok, false);
  assert.equal(Teach.parseGame('').ok, false);
}
// ---- openings
{
  const n = await Openings.ready;
  log('openings loaded', n);
  assert.ok(n >= 600);
  const c = new Chess(); c.move('f3');
  assert.equal(Openings.lookup(c.fen()).name, 'Barnes Opening');
  log('barnes:', Openings.about('Barnes Opening'));
  const it = Openings.nameOfGame(new Chess().fen(), ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'h6', 'a3']);
  log('italian:', it.name, '|', Openings.numbered(it.moves));
  assert.ok(it.name.startsWith('Italian Game'));
  // a transposition: 1.Nf3 Nc6 2.e4 e5 3.Bc4 reaches the Italian Game by another road
  const tr = Openings.nameOfGame(new Chess().fen(), ['Nf3', 'Nc6', 'e4', 'e5', 'Bc4']);
  log('transposed:', tr.name); assert.ok(tr.name.startsWith('Italian Game'));
  assert.equal(Openings.nameOfGame('8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', []), null);
  log('find sicilian:', Openings.find('what is the sicilian?').map((e) => e.name));
  log('find fried liver:', Openings.find('tell me about the fried liver').map((e) => e.name));
  log('find f3:', Openings.find('there is an opening where pawn f3 then pawn e4').map((e) => e.name));
  log('define:', Openings.define('what is a fork and what is zugzwang?').map((w) => w.term));
  assert.deepEqual(Openings.define('what is a fork?').map((w) => w.term), ['fork']);
  // how many of the listed openings have a note
  const { BOOK } = await import('./sitejs/openings-data.js');
  const names = BOOK.split('\n').filter(Boolean).map((l) => l.split('\t')[1]);
  const without = names.filter((x) => !Openings.about(x).idea);
  const fam = [...new Set(without.map((x) => x.split(':')[0]))];
  log('names', names.length, 'without a note', without.length, '| families without:', fam.join(', '));
}
// ---- the trick-playing style follows its script when the moves are sound
{
  // asked about one move only (searchmoves), the stand-in engine rates it from the table given, or as fine
  const fake = (best, alone = {}) => async (fen, opts = {}) => (opts.searchmoves
    ? { bestmove: opts.searchmoves[0], lines: [{ uci: opts.searchmoves[0], score: { cp: alone[opts.searchmoves[0]] ?? 10 }, pv: opts.searchmoves, depth: 3, slot: 1 }] }
    : { bestmove: best[0], lines: best.map((uci, i) => ({ uci, score: { cp: 30 - i * 5 }, pv: [uci], depth: 3, slot: i + 1 })) });
  const start = new Chess().fen();
  let n = 0;
  for (let i = 0; i < 40; i++) if (await chooseMove(fake(['d2d4', 'e2e4', 'g1f3', 'c2c4']), start, BOTS[0], Math.random, 'tricky') === 'e2e4') n++;
  log('tricky opens e4:', n, 'of 40'); assert.ok(n >= 28);
  const c = new Chess(); for (const m of ['e4', 'e5', 'Bc4', 'Nc6']) c.move(m);
  let q = 0;
  for (let i = 0; i < 40; i++) if (await chooseMove(fake(['g1f3', 'd1h5', 'd2d3', 'b1c3']), c.fen(), BOTS[0], Math.random, 'tricky') === 'd1h5') q++;
  log('tricky brings the queen to h5:', q, 'of 40'); assert.ok(q >= 28);
  // a scripted move the engine did not list is still found, unless it loses something
  let b1 = 0, b2 = 0; const afterE4 = new Chess(); afterE4.move('e4'); afterE4.move('a6');
  for (let i = 0; i < 40; i++) {
    if (await chooseMove(fake(['d2d4', 'g1f3', 'b1c3']), afterE4.fen(), BOTS[0], Math.random, 'tricky') === 'f1c4') b1++;
    if (await chooseMove(fake(['d2d4', 'g1f3', 'b1c3'], { f1c4: -400, d1h5: -400, d1f3: -400 }), afterE4.fen(), BOTS[0], Math.random, 'tricky') === 'f1c4') b2++;
  }
  log('tricky finds Bc4 off the engine list:', b1, 'of 40; when it would lose something:', b2); assert.ok(b1 >= 25); assert.ok(b2 <= 5, `${b2}`);
  // it always takes a mate in one
  const m = new Chess(); for (const x of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']) m.move(x);
  const mate = async () => ({ bestmove: 'h5f7', lines: [{ uci: 'h5f7', score: { mate: 1 }, pv: ['h5f7'], depth: 2, slot: 1 }, { uci: 'd2d3', score: { cp: 0 }, pv: ['d2d3'], depth: 2, slot: 2 }] });
  for (let i = 0; i < 20; i++) assert.equal(await chooseMove(mate, m.fen(), BOTS[0], Math.random, 'tricky'), 'h5f7');
  // steady style is unchanged by the new argument
  // (a fixed dice roll that never triggers the bot's deliberate blunder, which picks from outside the list)
  assert.ok(['d2d4', 'e2e4', 'g1f3', 'c2c4'].includes(await chooseMove(fake(['d2d4', 'e2e4', 'g1f3', 'c2c4']), start, BOTS[5], () => 0.99)));
}
// ---- drills are legal positions with White to move
for (const d of Plan.DRILLS) {
  const c = new Chess(d.fen); assert.equal(c.turn(), 'w', d.id); assert.ok(Plan.DRILL_GROUPS.some((g) => g.id === d.group), d.id);
  // a legal position: the side that has just moved is not in check (an engine can crash on one that is)
  const f = d.fen.split(' '); f[1] = 'b'; f[3] = '-';
  assert.ok(!new Chess(f.join(' ')).isCheck(), `${d.id}: Black is in check with White to move`);
  assert.ok(!c.isGameOver(), d.id);
}
log('drills', Plan.DRILLS.map((d) => d.id).join(' '));
console.log('extras tests passed');
