import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { moveFacts, settledNet } from './sitejs/analysis.js';
import * as Coach from './sitejs/coach.js';
import * as Show from './sitejs/show.js';

const after = (fen, ...ucis) => { const c = new Chess(fen); for (const u of ucis) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return c.fen(); };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// --- the count is made once the taking is done ---
const ed = after(START, 'e2e4', 'd7d5');
assert.equal(settledNet(ed, ['e4d5'], 'w'), 0, 'pawn takes pawn, queen takes back: nothing won');
assert.equal(settledNet(ed, ['e4d5', 'd8d5'], 'w'), 0);
assert.equal(settledNet(ed, ['g1f3'], 'w'), -1, 'leaving the pawn to be taken costs it');
const v = Show.verdictFrame(ed, after(ed, 'e4d5'), 'w', ['e4', 'd5']);
assert.match(v.text, /The taking is not over: their queen takes your pawn on d5 next\. Count the pieces after that: nobody has won anything\./, v.text);
assert.equal(v.tone, 'info');
const v2 = Show.verdictFrame(ed, after(ed, 'e4d5', 'd8d5'), 'w', ['d8', 'd5']);
assert.equal(v2.text, 'Count the pieces: nobody has won anything.');
// A queen that takes a defended pawn: the count says a queen for a pawn, not "a pawn ahead".
const qx = after(START, 'e2e4', 'e7e5', 'd1h5', 'b8c6');
const v3 = Show.verdictFrame(qx, after(qx, 'h5e5'), 'w', ['h5', 'e5']);
assert.match(v3.text, /their knight takes your queen on e5 next\. Count the pieces after that: you come out 8 points behind/, v3.text);
assert.equal(v3.tone, 'bad');

// --- save: any move that leaves nothing to take does the job ---
const SAVE = 'rnbqkbnr/pppp1ppp/8/8/4p3/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 3';
const ctx = (o) => ({ drop: 8, bestNet: 0, mineNet: 0, mineMate: 0, lostMate: null, bestMate: 0, best: moveFacts(SAVE, 'f3d4'), reply: null, ...o });
let j = Coach.judgeTry('save', moveFacts(SAVE, 'f3g1'), ctx());
assert.ok(j.ok && !j.close, 'a safe retreat is right');
assert.match(j.lines[0], /does the job/);
assert.equal(j.lines.length, 1, 'no "stronger" line when no reason can be given for it');
j = Coach.judgeTry('save', moveFacts(SAVE, 'f3g1'), ctx({ bestNet: 1 }));
assert.match(j.lines[1], /Stronger still was Nd4: it wins 1 point\./);
// A queen traded for a queen is a queen saved, and it is not called a piece left to be taken.
{
  const Q = '6k1/3q1ppp/3Q4/4P3/8/8/5PPP/6K1 b - - 0 1';
  const f = moveFacts(Q, 'd7d6');
  const jq = Coach.judgeTry('save', f, ctx({ drop: 8, mineNet: 0, bestNet: 0, best: moveFacts(Q, 'd7e8') }));
  assert.ok(jq.ok && !jq.close, 'the even queen trade is accepted');
  assert.match(jq.lines[0], /traded it off, and nothing is lost/);
  const d = Coach.diagnose(f, { reply: 'e5d6' });
  assert.ok(!d.lines.join(' ').includes('You put your'), d.lines.join(' '));
}
j = Coach.judgeTry('save', moveFacts(SAVE, 'f3g5'), ctx({ mineNet: -3 }));
assert.ok(!j.ok && j.sharp);
assert.match(j.lines[0], /You put your knight on g5, where their queen on d8 can take it/);
j = Coach.judgeTry('save', moveFacts(SAVE, 'a2a3'), ctx({ mineNet: -3 }));
assert.ok(!j.ok);
assert.match(j.lines[0], /Your knight on f3 is still under attack from their pawn on e4/);
j = Coach.judgeTry('save', moveFacts(SAVE, 'f3g1'), ctx({ mineNet: -3 }));
assert.ok(!j.ok, 'safe to the eye but losing later is not accepted');
assert.match(j.lines[0], /looks safe, but it loses material a few moves on/);
j = Coach.judgeTry('save', moveFacts(SAVE, 'f3g1'), ctx({ drop: 2 }));
assert.ok(j.ok && j.close);

// --- mate in one must be mate, whatever else the move wins ---
const M1 = '6k1/5ppp/8/8/8/8/8/R3K2Q w Q - 0 1';
j = Coach.judgeTry('mate1', moveFacts(M1, 'a1a8'), ctx({ drop: 0 }));
assert.ok(j.ok && j.close);
j = Coach.judgeTry('mate1', moveFacts(M1, 'a1a7'), ctx({ drop: 0 }));
assert.ok(!j.ok && j.sharp);
assert.match(j.lines[0], /not a check/);
const M1b = '6k1/5pp1/8/8/8/8/8/R3K3 w Q - 0 1';
j = Coach.judgeTry('mate1', moveFacts(M1b, 'a1a8'), ctx({ drop: 0 }));
assert.ok(!j.ok);
assert.match(j.lines[0], /check, but not checkmate: their king steps to h7/);

// --- mate in two: only a mate in two counts ---
j = Coach.judgeTry('mate2', moveFacts(M1b, 'a1a7'), ctx({ drop: 1, mineMate: 2 }));
assert.ok(j.ok);
j = Coach.judgeTry('mate2', moveFacts(M1b, 'a1a7'), ctx({ drop: 1, mineMate: 4 }));
assert.ok(!j.ok);
assert.match(j.lines[0], /takes 4 moves to mate/);
j = Coach.judgeTry('mate2', moveFacts(M1b, 'a1a7'), ctx({ drop: 1, mineNet: 5 }));
assert.ok(!j.ok);
assert.match(j.lines[0], /wins material, but this position holds a forced checkmate in two/);

// --- free piece: the capture must be about as big as the biggest one ---
const FREE = after(START, 'e2e4', 'e7e5', 'g1f3', 'd8g5');   // queen left where the knight takes it
j = Coach.judgeTry('free', moveFacts(FREE, 'f3e5'), ctx({ drop: 12, mineNet: 1, bestNet: 9, best: moveFacts(FREE, 'f3g5') }));
assert.ok(!j.ok && j.sharp);
assert.match(j.lines[0], /wins 1 point, but there is 9 points to win here/);
j = Coach.judgeTry('free', moveFacts(FREE, 'f3g5'), ctx({ drop: 6, mineNet: 9, bestNet: 9 }));
assert.ok(j.ok);
j = Coach.judgeTry('free', moveFacts(FREE, 'b1c3'), ctx({ drop: 30, mineNet: 0, bestNet: 9 }));
assert.ok(!j.ok);
assert.match(j.lines[0], /Nothing was taken/);
// A tactic step: winning the same by another road is right; less is not.
j = Coach.judgeTry('fork', moveFacts(FREE, 'f3g5'), ctx({ drop: 7, mineNet: 9, bestNet: 9 }));
assert.ok(j.ok && !j.close);
j = Coach.judgeTry('fork', moveFacts(FREE, 'f3e5'), ctx({ drop: 20, mineNet: 1, bestNet: 9 }));
assert.ok(!j.ok);
// A forced mate against him is never right.
j = Coach.judgeTry('save', moveFacts(SAVE, 'f3g1'), ctx({ lostMate: 2 }));
assert.ok(!j.ok);

// --- stopping a mate: taking the mating piece is right even when it leaves a pawn ---
{
  const { PUZZLES } = await import('./sitejs/puzzles.js');
  const D = PUZZLES.find((p) => p.id === 'p056').fen;
  const f = moveFacts(D, 'f7e6');
  assert.ok(f && f.capture && f.capture.type === 'q', 'the pawn takes the queen that threatened mate');
  let d = Coach.judgeTry('defend', f, ctx({ drop: 6, mineNet: 8, bestNet: 9, best: moveFacts(D, 'd4e6') }));
  assert.ok(d.ok && !d.close, 'taking the mating queen does the job');
  assert.match(d.lines[0], /checkmate is stopped and you come out 8 points ahead/);
  d = Coach.judgeTry('defend', moveFacts(D, 'c5b4'), ctx({ drop: 60, mineNet: 0, bestNet: 9, lostMate: 1, best: moveFacts(D, 'd4e6') }));
  assert.ok(!d.ok);
  // Stopping the mate may cost a pawn, not more.
  d = Coach.judgeTry('defend', f, ctx({ drop: 9, mineNet: -1, bestNet: 0, best: moveFacts(D, 'd4e6') }));
  assert.ok(d.ok); assert.match(d.lines[0], /checkmate is stopped\. It costs you 1 point\./);
  d = Coach.judgeTry('defend', f, ctx({ drop: 20, mineNet: -3, bestNet: 0, best: moveFacts(D, 'd4e6') }));
  assert.ok(!d.ok);
}

// --- hints say something about this position ---
const M2 = 'r5k1/5ppp/8/8/8/8/5PPP/1R2R1K1 w - - 0 1';
let lad = Coach.hintLadder(moveFacts(M1, 'a1a8'), { mateIn: 1 });
assert.equal(lad.length, 4);
assert.match(lad[0].text, /checkmate in one move\. You have \d+ checks? here/);
lad = Coach.hintLadder(moveFacts(M2, 'e1e8'), { mateIn: 2 });
assert.match(lad[0].text, /checkmate in 2 moves/);
assert.match(lad[1].text, /first move is a check/);
lad = Coach.hintLadder(moveFacts(SAVE, 'f3d4'), {});
assert.match(lad[0].text, /Your knight on f3 is the one in danger: their pawn on e4 attacks it/);
assert.ok(lad[0].shapes.length === 2);
assert.match(lad[1].text, /Here: move it away to a safe square/);
for (const l of [lad, Coach.hintLadder(moveFacts(FREE, 'f3g5'), {})]) for (const rung of l) assert.ok(!/last move/.test(rung.text), rung.text);
assert.match(Coach.hintLadder(moveFacts(FREE, 'f3g5'), {})[1].text, /taken for free/);
console.log('fix tests passed');

// --- a ping while in check still sees a piece that is attacked ---
{
  const c = new Chess();
  for (const s of ['e4', 'Nc6', 'Nf3', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'Bc4', 'Bg4', 'Bxf7+', 'Kd7', 'Bxg8', 'Rxg8', 'Ne5+', 'Qxe5+']) c.move(s);
  const ping = Coach.pingSquare(c.fen(), 'd1', 'w');
  const text = ping.lines.join(' ');
  assert.match(text, /Attacked by their bishop on g4/);
  assert.match(text, /You are in check, and this is in danger too/);
  assert.ok(!/safe for now/.test(text), text);
  // Out of check nothing changes: a defended piece attacked by an equal one is still called safe.
  const calm = Coach.pingSquare('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'e5', 'b').lines.join(' ');
  assert.match(calm, /It can be won|Attacked by/);
}
// --- the pass mark: how many in a row from here ---
{
  const C = await import('./sitejs/course.js');
  assert.equal(C.toPass([]), 8);
  assert.equal(C.toPass([1, 1, 1, 1, 1, 1, 1, 1]), 0);
  assert.equal(C.toPass([1, 0, 1, 1, 0, 1, 1, 0]), 4);
  assert.equal(C.toPass([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 8);
  const T = await import('./sitejs/teach.js');
  // Their second threat in a row is not asked about, unless it is a mate threat.
  const prof = { settings: {}, skills: {} };
  const q = { answers: ['e5'], critical: true, mate: false };
  assert.equal(T.askPolicy(prof, q, { asked: 0, nullAsked: 0, lastAskedTurn: 3, turn: 4, moveNumber: 5 }, () => 0), false);
  assert.equal(T.askPolicy(prof, q, { asked: 0, nullAsked: 0, lastAskedTurn: 2, turn: 4, moveNumber: 5 }, () => 0), true);
  assert.equal(T.askPolicy(prof, { ...q, mate: true }, { asked: 0, nullAsked: 0, lastAskedTurn: 3, turn: 4, moveNumber: 5 }, () => 0), true);
}
// --- the two-rook drill has a ladder written down, and it ends in mate ---
{
  const P = await import('./sitejs/plan.js');
  const rr = P.DRILLS.find((d) => d.id === 'rr');
  const c = new Chess(rr.fen);
  for (const u of rr.demo.split(' ')) c.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
  assert.ok(c.isCheckmate()); assert.equal(rr.steps.length, 5);
  const lad = Coach.hintLadder(moveFacts('6k1/5ppp/8/8/8/8/5PPP/3q2K1 w - - 0 1'.replace('3q2K1', '6K1').replace('8/8/8/8/5PPP', '8/8/8/3q4/5PPP'), 'h2h3'), {});
  assert.match(lad[1].text, /Here: /);
}
console.log('fix tests, second part, passed');
