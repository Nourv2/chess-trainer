import assert from 'node:assert/strict';
import { moveFacts } from './sitejs/analysis.js';
import * as Coach from './sitejs/coach.js';
import * as Teach from './sitejs/teach.js';
const why = (fen, uci) => { const f = moveFacts(fen, uci); const e = Coach.explainGood(f, {}); return { text: e.lines.join(' | '), kind: e.kind, rule: e.rule }; };
const cases = [
  ['rook to an open file', '4k3/pp3ppp/8/8/8/8/PP3PPP/R3K3 w Q - 0 1', 'a1d1', /open d-file/],
  ['an escape square', 'r5k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'h2h3', /square to step to/],
  ['a pawn trade is not "claiming the centre"', 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4d5', /pawn/],
  ['saving a pawn that hangs keeps its own wording', 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'd2d3', /was under attack from their knight on f6\. This defends it/],
  ['one more defender', 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3', 'd2d3', /adds a defender to your pawn on e4, which their knight on f6 attacks/],
  ['a passed pawn', '8/8/8/4P3/8/8/k6K/8 w - - 0 1', 'e5e6', /passed/],
  ['the king in the endgame', '8/8/4k3/8/8/8/8/4K3 w - - 0 1', 'e1e2', /fighting piece/],
  ['pawn support for the centre', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd2d3', /backs up your pawn on e4|opens a diagonal/],
  ['a better square', '4k3/8/8/8/8/8/8/N3K3 w - - 0 1', 'a1b3', /reaches/],
];
for (const [name, fen, uci, re] of cases) {
  const w = why(fen, uci);
  console.log(`${name}: ${w.text}  [${w.kind}]`);
  assert.match(w.text, re, name);
  assert.ok(!/quiet move that keeps every piece safe/.test(w.text), `${name}: no stock line`);
}
assert.ok(!/claims the centre/.test(why('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4d5').text));
// tactical reasons still come first, and a quiet reason never turns a move into a "concept"
assert.equal(why('3qk3/8/8/8/7B/5N2/8/6K1 w - - 0 1', 'h4d8').kind, 'capture');
assert.equal(Teach.conceptOfMove(moveFacts('4k3/pp3ppp/8/8/8/8/PP3PPP/R3K3 w Q - 0 1', 'a1d1'), {}), null);
// the new idea has a lesson and an example
const L = Teach.lesson('defend');
assert.ok(L && L.example && L.concept.name, 'a lesson on stopping a checkmate');
console.log('defend lesson:', L.concept.name, '| example', L.example.id);
console.log('quiet tests passed');
