// Openings in depth: every answer legal, every road consistent, the numbers behave, and the training covers what it should.
import assert from 'node:assert';
import * as D from './sitejs/depth.js'; import * as C from './sitejs/course.js'; import { REPLIES } from './sitejs/replies.js'; import { Chess } from './sitejs/lib.js';
let n = 0;
for (const op of C.LIBRARY) {
  assert.ok(REPLIES[op.id], op.id); const t = D.parse(op.id, REPLIES[op.id]);
  for (const q of t.pos) { n += 1; const c = new Chess(); for (const s of q.seq) c.move(s); assert.equal(c.turn(), op.side); const f = c.fen(); c.move(q.a); for (const a of q.alt) new Chess(f).move(a); for (const m of q.next) new Chess(c.fen()).move(m.san); assert.ok(q.key && q.ply <= 20); const x = D.find(t, q.seq); assert.ok(x && x.q); }
  assert.equal(new Set(t.pos.map((q) => q.key)).size, t.pos.length);
  const profile = {}; const st = D.state(profile, op.id);
  // Our own lines keep their own answers.
  for (const l of op.lines.filter((x) => x.kind === 'main').slice(0, 1)) { const m = C.lineMoves(l); for (let i = t.root.length + 1; i < Math.min(m.length, 8); i += 2) { const x = D.find(t, m.slice(0, i)); if (x && x.q && !x.answered) assert.equal(x.q.a.replace(/[+#]/g, ''), m[i].replace(/[+#]/g, ''), `${op.id} ${m.slice(0, i + 1).join(' ')}`); } }
  // A learner who answers everything right: the known part grows, and is never larger than what is there.
  const day = Math.floor(Date.now() / 864e5); for (let r = 0; r < 400; r++) { const g = D.target(t, st); assert.ok(g); D.record(profile, op.id, g, true, day); }
  const cov = D.cover(t, st); for (const c of cov) assert.ok(c.can <= c.has + 1e-9 && c.has <= 1); assert.ok(cov[0].can > 0.8, `${op.id} ${cov[0].can}`); assert.ok(D.count(t, st).known > 60, op.id);
  const g = D.target(t, st); D.record(profile, op.id, g, false, day); assert.ok(!D.known(st, g));
  console.log(op.id.padEnd(13), String(t.pos.length).padStart(4), cov.map((c) => Math.round(c.has * 100)).join(' '), '| ready', Math.round(D.ready(t, st) * 100));
}
console.log('deep tests passed:', n, 'positions');
