import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import * as Show from './sitejs/show.js';
import { PUZZLES } from './sitejs/puzzles.js';

const SQ = /^[a-h][1-8]$/;
const okFrames = (frames, label) => {
  for (const f of frames) {
    assert.doesNotThrow(() => new Chess(f.fen), `${label}: bad fen ${f.fen}`);
    assert.ok(f.text && f.text.length >= 6 && f.text.length <= 175, `${label}: caption length ${f.text && f.text.length}: ${f.text}`);
    assert.ok(Array.isArray(f.shapes), `${label}: shapes`);
    for (const s of f.shapes) { assert.match(s.orig, SQ, `${label}: orig`); if (s.dest) assert.match(s.dest, SQ, `${label}: dest`); assert.ok(s.brush || s.mark, `${label}: brush or mark`); }
    if (f.last) { assert.match(f.last[0], SQ); assert.match(f.last[1], SQ); }
  }
};

// 1. the mate from his screenshot: Qxg2#, guarded by the bishop on b7
{
  const fen = '1r3r1k/1b5p/p1qbBnpQ/4pNB1/3p4/8/PP3PPP/R4RK1 b - - 0 1';
  const frames = Show.lineFrames(fen, ['c6g2'], 'b', { why: true });
  okFrames(frames, 'mate');
  const text = frames.map((f) => f.text).join(' | ');
  console.log('1 mate:', text);
  assert.match(frames[0].text, /target is their king on g1/);
  assert.ok(frames.some((f) => /cannot take the queen: your bishop on b7 guards it/.test(f.text)), 'the guard is shown');
  const guard = frames.find((f) => /guards it/.test(f.text));
  assert.ok(guard.shapes.some((s) => s.orig === 'b7' && s.dest === 'g2'), 'arrow from b7 to g2');
  const run = frames.find((f) => /cannot run/.test(f.text));
  assert.ok(run, 'escape squares shown');
  assert.deepEqual(run.shapes.filter((s) => s.mark === 'block').map((s) => s.orig).sort(), ['f1', 'f2', 'h2']);
  assert.deepEqual(run.shapes.filter((s) => s.mark === 'x').map((s) => s.orig).sort(), ['h1']);
  assert.match(frames[frames.length - 1].text, /^Checkmate/);
  assert.ok(frames.filter((f) => f.move).length === 1, 'one move played');
}

// 2. every puzzle gets a walkthrough that is well formed
{
  let n = 0; let total = 0; const kinds = {};
  for (const p of PUZZLES) {
    const you = p.fen.split(' ')[1];
    const frames = Show.lineFrames(p.fen, [p.best], you, { why: true });
    assert.ok(frames.length >= 1, `${p.id}: no frames`);
    okFrames(frames, p.id);
    assert.ok(frames.some((f) => f.move && f.move.mine), `${p.id}: the move is played`);
    n += 1; total += frames.length;
    kinds[p.theme] = (kinds[p.theme] || 0) + frames.length;
  }
  console.log('2 puzzles:', n, 'frames per puzzle', (total / n).toFixed(1), JSON.stringify(kinds));
}

// 3. a defend puzzle shows the threat first
{
  const p = PUZZLES.find((x) => x.theme === 'defend');
  const you = p.fen.split(' ')[1];
  const frames = Show.lineFrames(p.fen, [p.best], you, { why: true });
  console.log('3 defend:', frames.map((f) => f.text).join(' | '));
  assert.match(frames[0].text, /^Danger: they threaten .*checkmate/);
  assert.ok(frames[0].shapes.some((s) => s.brush === 'red' && s.dest));
}

// 4. his own sentence, from his second screenshot
{
  const fen = '4r1k1/6p1/1pp2p1p/p2p1b2/PP1P4/2NQ1P1q/2PB3P/3R2K1 w - - 0 1';
  const q = 'okay but what if I do d3 to f1 then he goes h3 to f1 captures me then I go d1 rook to f1 to recapture then he goes a5 to b4 to get my pawn, then he could do f5 bishop to c2 and get a free pawn no ?';
  const p = Show.parseLine(q, fen);
  console.log('4 said:', p.moves.map((m) => m.san).join(' '), JSON.stringify(p.stop));
  assert.deepEqual(p.moves.map((m) => m.san), ['Qf1', 'Qxf1+', 'Rxf1', 'axb4']);
  assert.equal(p.stop.kind, 'turn');
  assert.equal(p.stop.san, 'Bxc2');
  assert.ok(Show.isLine(q, p));
  const frames = Show.saidFrames(p, 'w');
  okFrames(frames, 'said');
  console.log('4 frames:', frames.map((f) => f.text).join(' | '));
  assert.equal(frames.filter((f) => f.move).length, 4);
  const lastF = frames[frames.length - 1];
  assert.match(lastF.text, /it is your move here, not theirs/);
  assert.match(lastF.text, /Bxc2 would win your pawn/);
  assert.ok(lastF.shapes.some((s) => s.orig === 'f5' && s.dest === 'c2' && s.brush === 'red'));
  // the same from the position after the answer finds less, so the puzzle's start is chosen
  const after = new Chess(fen); after.move('Qf1');
  const best = Show.parseBest(q, [after.fen(), fen]);
  assert.equal(best.fen, fen);
}

// 5. other ways of writing a line
{
  const start = new Chess().fen();
  const a = Show.parseLine('e4 e5 nf3 nc6 bc4', start);
  assert.deepEqual(a.moves.map((m) => m.san), ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  const b = Show.parseLine('what if I play knight to f3 and he plays pawn to d5', start);
  assert.deepEqual(b.moves.map((m) => m.san), ['Nf3', 'd5']);
  const c = Show.parseLine('g1f3 d7d5', start);
  assert.deepEqual(c.moves.map((m) => m.san), ['Nf3', 'd5']);
  const d = Show.parseLine('after e4 e5 Nf3 Nc6 Bc4 Bc5 I castle', start);
  assert.deepEqual(d.moves.map((m) => m.san), ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']);
  const e = Show.parseLine('a1 to a5', start);
  assert.equal(e.moves.length, 0);
  assert.equal(e.stop.kind, 'illegal');
  assert.match(e.stop.text, /pawn on a2 is in the way/);
  const f = Show.parseLine('is b4 safe', start);
  assert.ok(!Show.isLine('is b4 safe', f), 'a square in a question is not a line');
  const g = Show.parseLine('what is a fork', start);
  assert.ok(!Show.isLine('what is a fork', g));
  const h = Show.parseLine('what if he goes e7 to e5', start);   // their move, on my turn
  assert.equal(h.stop && h.stop.kind, 'turn');
  assert.ok(Show.isLine('what if he goes e7 to e5', h));
  const i = Show.parseLine('exd5 then Qxd5', 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
  assert.deepEqual(i.moves.map((m) => m.san), ['exd5', 'Qxd5']);
  const fr = Show.saidFrames(i, 'w');
  okFrames(fr, 'trade');
  assert.match(fr[fr.length - 1].text, /nobody has won anything/);
  console.log('5 forms ok');
}

// 6. a line with a material count at the end
{
  // White wins a free knight
  const fen = 'r1bqkb1r/pppp1ppp/2n5/4p3/4n3/2N2N2/PPPPQPPP/R1B1KB1R w KQkq - 0 1';
  const frames = Show.lineFrames(fen, ['c3e4'], 'w', { why: true, verdict: true });
  okFrames(frames, 'free');
  console.log('6 free:', frames.map((f) => f.text).join(' | '));
  assert.match(frames[0].text, /nothing defends it/);
  assert.match(frames[frames.length - 1].text, /you come out a piece ahead/);
}

// 7. steps asked for by the AI coach
{
  const fen = '1r3r1k/1b5p/p1qbBnpQ/4pNB1/3p4/8/PP3PPP/R4RK1 b - - 0 1';
  const r = Show.stepFrames(fen, [
    { caption: 'Your queen and bishop line up on the long diagonal.', arrows: ['b7g2'], squares: ['c6', 'g2'] },
    { move: 'Qxg2', caption: 'The queen lands next to the king.' },
  ], 'b');
  okFrames(r.frames, 'steps');
  assert.equal(r.report.length, 2);
  assert.equal(r.report[1].move, 'Qxg2#');
  assert.ok(r.frames.length > 2, 'mate is explained after the last step');
  const bad = Show.stepFrames(fen, [{ move: 'Qxh2', caption: 'x' }], 'b');
  assert.equal(bad.report[0].legal, false);
  console.log('7 steps ok');
}

// 8. their mate is explained from his side
{
  const fen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
  const frames = Show.mateFrames(fen, 'w');
  okFrames(frames, 'fool');
  console.log('8 their mate:', frames.map((f) => f.text).join(' | '));
  assert.ok(frames.length >= 2);
}
console.log('show tests passed');
