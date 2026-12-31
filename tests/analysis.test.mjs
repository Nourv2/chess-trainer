import assert from 'node:assert/strict';
import { Chess } from './sitejs/lib.js';
import * as A from './sitejs/analysis.js';

const sq = (list) => list.map((x) => x.square).sort().join(',');

// SEE
let c = new Chess('4k3/8/3p4/4N3/8/8/8/4K3 b - - 0 1');
assert.equal(A.see(c, 'e5'), 3, 'pawn takes undefended knight');
c = new Chess('4k3/8/3p4/4N3/3P4/8/8/4K3 b - - 0 1');
assert.equal(A.see(c, 'e5'), 2, 'pawn takes defended knight: +3 -1');
c = new Chess('4k3/8/3b4/4N3/3P4/8/8/4K3 b - - 0 1');
assert.equal(A.see(c, 'e5'), 0, 'bishop for defended knight is even, not worth it');
c = new Chess('3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1');
assert.equal(A.see(c, 'd5'), 1, 'two rooks vs one defender on a pawn');
c = new Chess('3rk3/3r4/8/3p4/8/8/3R4/3RK3 w - - 0 1');
assert.equal(A.see(c, 'd5'), 0, 'two rooks vs two defenders on a pawn: not worth it');

// hanging
assert.equal(sq(A.hanging('4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1', 'w')), 'e5');
assert.equal(sq(A.hanging('4k3/8/3p4/4N3/3P4/8/8/4K3 w - - 0 1', 'w')), 'e5', 'defended knight still hangs to a pawn');
assert.equal(sq(A.hanging('4k3/8/3b4/4N3/3P4/8/8/4K3 w - - 0 1', 'w')), '', 'even trade is not hanging');
assert.equal(sq(A.hanging('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w')), '');

// mate threats (Scholar's mate set-up)
const scholar = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
assert.deepEqual(A.mateThreats(scholar, 'w').map((m) => m.san), ['Qxf7#']);
assert.equal(A.mateThreats(scholar, 'b').length, 0);

// moveFacts: hung the queen by moving into attack
let f = A.moveFacts('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Qh4');
assert.equal(f.newHanging.length, 1); assert.equal(f.newHanging[0].square, 'h4'); assert.equal(f.newHanging[0].why, 'moved-into-attack');
assert.equal(f.newHanging[0].gain, 9);

// knight fork with check
f = A.moveFacts('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+');
assert.ok(f.fork, 'fork found'); assert.equal(sq(f.fork.targets), 'a8,e8'); assert.equal(f.fork.targets[0].type, 'k');
// not a fork if the knight is simply taken
f = A.moveFacts('r2qk3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+');
assert.equal(f.fork, undefined, 'queen takes the forking knight');
assert.equal(f.newHanging[0].square, 'c7');

// absolute pin
f = A.moveFacts('r1bqkbnr/ppp2ppp/2np4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4', 'Bb5');
assert.ok(f.pin && f.pin.absolute && f.pin.pinned.square === 'c6' && f.pin.behind.type === 'k');
assert.equal(f.develops, true);

// back-rank mate
f = A.moveFacts('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#');
assert.equal(f.mate, true);

// moved the only defender away
f = A.moveFacts('3qk3/8/8/8/7B/5N2/8/6K1 w - - 0 1', 'Ne5');
assert.equal(f.newHanging.length, 1); assert.equal(f.newHanging[0].square, 'h4'); assert.equal(f.newHanging[0].why, 'removed-defender');

// ignored an existing threat
f = A.moveFacts('4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1', 'h3');
assert.equal(f.stillHanging.length, 1); assert.equal(f.stillHanging[0].square, 'e5'); assert.equal(f.newHanging.length, 0);
// ... and saving it
f = A.moveFacts('4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1', 'Nf3');
assert.equal(f.saved.length, 1); assert.equal(f.saved[0].how, 'moved'); assert.equal(f.myHangAfter.length, 0);
// saving by defending
f = A.moveFacts('4k3/8/3b4/4N3/8/8/7P/4K3 w - - 0 1', 'h4');
assert.equal(f.stillHanging.length, 1);
f = A.moveFacts('4k3/8/3b4/4N3/8/3P4/8/4K3 w - - 0 1', 'd4');
assert.equal(f.saved.length, 1); assert.equal(f.saved[0].how, 'defended');
// saving by capturing the attacker
f = A.moveFacts('4k3/8/3b4/4N3/8/8/8/3RK3 w - - 0 1', 'Rxd6');
assert.equal(f.saved[0].how, 'captured'); assert.equal(f.capture.net, 3); assert.equal(f.capture.defended, false);

// bad trade
f = A.moveFacts('4k3/5p2/4p3/8/2B5/8/8/4K3 w - - 0 1', 'Bxe6');
assert.equal(f.capture.net, -2); assert.equal(f.capture.defended, true);
assert.equal(f.newHanging[0].square, 'e6');

// free capture
f = A.moveFacts('4k3/8/8/4n3/8/8/4R3/4K3 w - - 0 1', 'Rxe5+');
assert.equal(f.capture.net, 3); assert.equal(f.capture.defended, false);

// skewer through the king
f = A.moveFacts('q3k3/8/8/8/8/8/8/4K2R w - - 0 1', 'Rh8+');
assert.ok(f.skewer && f.skewer.front.type === 'k' && f.skewer.back.square === 'a8', 'rook checks king, queen behind');

// discovered attack: knight moves, bishop hits the queen
f = A.moveFacts('3qk3/8/8/8/3N4/8/8/3RK3 w - - 0 1', 'Nc6');
assert.ok(f.discovered && f.discovered.slider.square === 'd1' && f.discovered.target.square === 'd8');

// parried mate: black must stop Qxf7#
f = A.moveFacts(scholar, 'Qe7');
assert.equal(f.parriedMate, true);
f = A.moveFacts(scholar, 'Nf6');
assert.equal(f.parriedMate, false); assert.equal(f.theirMatesNow.length, 1);

// new threat: attack on an undefended piece
f = A.moveFacts('4k3/8/8/4n3/8/8/8/3R2K1 w - - 0 1', 'Re1');
assert.equal(sq(f.newThreats), 'e5');

// opening habits and misc
f = A.moveFacts('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4');
assert.equal(f.centrePawn, true); assert.equal(f.develops, false);
f = A.moveFacts('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4');
assert.equal(f.san, 'e4');
assert.equal(A.moveFacts('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e5'), null);
f = A.moveFacts('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'O-O');
assert.equal(f.castle, true);

// squareFacts
let s = A.squareFacts('3qk3/8/8/8/7B/5N2/8/6K1 w - - 0 1', 'f3');
assert.equal(sq(s.guards), 'h4', 'knight guards the bishop');
assert.equal(s.danger, null);
s = A.squareFacts('3qk3/8/8/8/7B/5N2/8/6K1 w - - 0 1', 'h4');
assert.equal(sq(s.attackers), 'd8'); assert.equal(sq(s.defenders), 'f3');
s = A.squareFacts('3qk3/8/8/8/7B/5N2/8/6K1 w - - 0 1', 'd8');
assert.equal(s.attacks.length, 1); assert.equal(s.attacks[0].square, 'h4'); assert.equal(s.attacks[0].wins, -6);
s = A.squareFacts('4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1', 'e5');
assert.equal(s.danger.gain, 3);
s = A.squareFacts('4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1', 'c4');
assert.equal(s.empty, true); assert.equal(sq(s.white), 'e5');

// win%
assert.equal(Math.round(A.winPct(0)), 50); assert.ok(A.winPct(300) > 74 && A.winPct(300) < 76);
assert.equal(A.classifyDrop(16), 'blunder'); assert.equal(A.classifyDrop(11), 'mistake'); assert.equal(A.classifyDrop(6), 'inaccuracy'); assert.equal(A.classifyDrop(2), 'good');
assert.ok(A.scoreToCp({ mate: 1 }) > A.scoreToCp({ mate: 3 })); assert.ok(A.scoreToCp({ mate: -1 }) < A.scoreToCp({ mate: -3 }));

// opening habits
const g = new Chess();
for (const m of ['e4','e5','Nf3','Nc6','Bc4','Bc5','O-O','Nf6','d3','d6','Nc3','O-O','Bg5','h6','Bh4','a6','a3','b5','Ba2','Bb7','h3','Qd7','Re1','Rae8']) g.move(m);
let h = A.openingHabits(g.history({ verbose: true }), 'w');
assert.equal(h.clean, true); assert.equal(h.minorsOutBy10, 4); assert.equal(h.castledBy12, true);
const g2 = new Chess();
for (const m of ['e4','e5','Qh5','Nc6','Qf3','Nf6','Qb3','d6','a3','Be7','a4','O-O','a5','a6','h3','h6','h4','b5','g3','Bb7','g4','Qd7','g5','hxg5']) g2.move(m);
h = A.openingHabits(g2.history({ verbose: true }), 'w');
assert.equal(h.clean, false); assert.equal(h.earlyQueen, true);

// speed
const t0 = Date.now();
for (let i = 0; i < 50; i++) A.moveFacts('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 4 8', 'O-O');
console.log('moveFacts avg ms:', (Date.now() - t0) / 50);
console.log('analysis tests passed');
{ // short forced mates: found with every defence tried, and not invented
  const { forcedMate } = await import('./sitejs/analysis.js');
  const a = forcedMate('2b5/p6p/5r1k/4p3/5n2/3P4/PPP4P/6RK b - - 0 1', { ms: 5000 });
  if (a && a.n > 3) throw new Error('too long');
  if (forcedMate('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')) throw new Error('mate from the start');
  if (forcedMate('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1').uci !== 'd1d8') throw new Error('back rank');
}
