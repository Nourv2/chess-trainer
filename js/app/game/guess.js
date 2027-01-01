// After a training game he says first which move cost him the most, and only then the coach does. Looking back on his own
// before being told is the part that carries over to the next game.

import { t as T } from '../../i18n.js';
import { lock, say } from '../coach/log.js';
import { app } from '../core/state.js';

const name = (r) => `${Math.ceil(r.ply / 2)}. ${r.san}`;

// Three of his moves, in the order they were played: the one that cost the most and two that did little harm.
export function guessFrom(recs) {
  const own = recs.filter((r) => !r.undone && !r.guarded && Number.isFinite(r.drop));
  const worst = own.filter((r) => r.cls === 'mistake' || r.cls === 'blunder').sort((a, b) => b.drop - a.drop)[0];
  if (!worst) return null;
  const mild = own.filter((r) => r !== worst && r.drop < worst.drop / 3 && r.ply > 6).sort((a, b) => Math.abs(a.ply - worst.ply) - Math.abs(b.ply - worst.ply));
  const near = mild[0]; const far = mild.find((r) => near && Math.abs(r.ply - near.ply) >= 6) || mild[1];
  if (!near || !far) return null;
  return { worst, options: [worst, near, far].sort((a, b) => a.ply - b.ply) };
}

// Resolves with one sentence about his answer, or '' when he would rather just be told.
export function guessFirst(g, title) {
  const q = app.data.profile.settings.questions === false ? null : guessFrom(g.records);
  if (!q) return Promise.resolve('');
  return new Promise((done) => {
    const pick = (r) => (b, row) => {
      lock(row);
      done(r === q.worst ? T`You saw it yourself: ${name(q.worst)} cost you the most.` : T`Not ${name(r)}: the move that cost you the most was ${name(q.worst)}.`);
    };
    say({ tone: 'quiz', title, lines: [T('Before I tell you: which of these moves cost you the most?')],
      actions: [...q.options.map((r) => ({ label: name(r), fn: pick(r) })), { label: T('Just tell me'), fn: (b, row) => { lock(row); done(''); } }] });
  });
}
