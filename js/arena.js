import { t as T } from './i18n.js';
// The rated puzzles and the rush: the numbers behind them. No page and no board here.
// A puzzle has a difficulty rating (from the Lichess database); the learner gets one too, and the two are compared after every try.

export const IDEAS = [
  { id: 'all', title: T('Everything'), tags: '' },
  { id: 'mate1', title: T('Mate in one'), tags: '1' },
  { id: 'mate2', title: T('Mate in two'), tags: '2' },
  { id: 'mate3', title: T('Mate in three'), tags: '3' },
  { id: 'fork', title: T('Forks'), tags: 'f' },
  { id: 'line', title: T('Pins and skewers'), tags: 'pk' },
  { id: 'disc', title: T('Discovered attacks'), tags: 'd' },
  { id: 'guard', title: T('Pull a guard away'), tags: 'x' },
  { id: 'sac', title: T('Sacrifices'), tags: 's' },
  { id: 'defend', title: T('Defending'), tags: 'g' },
  { id: 'king', title: T('Attack on the king'), tags: 'cb' },
  { id: 'loose', title: T('Free and trapped pieces'), tags: 'ht' },
  { id: 'end', title: T('Endgames'), tags: 'e' },
  { id: 'open', title: T('Out of the opening'), tags: 'o' },
];
// What a puzzle was about, said after it is solved: the most telling tag first.
const NAMES = { 1: T('mate in one'), 2: T('mate in two'), 3: T('mate in three'), f: T('a fork'), p: T('a pin'), k: T('a skewer'), d: T('a discovered attack'), x: T('pulling a guard away'), b: T('the back rank'), t: T('a trapped piece'), g: T('a defence'), q: T('a quiet move'), i: T('the move in between'), s: T('a sacrifice'), h: T('a loose piece'), a: T('a pawn close to becoming a queen'), w: T('a pawn ending'), r: T('a rook ending'), c: T('an attack on the king'), e: T('an ending'), o: T('a tactic from the opening') };
export const nameOf = (tags) => { for (const k of '123fpkdxbtgqishawrceo') if (tags.includes(k)) return NAMES[k]; return ''; };

// One plain sentence on how the idea works, for the ideas that a name alone does not explain.
const TELL = { f: T('One move, two targets: they can save only one.'), p: T('The piece in front cannot move away, because something bigger stands behind it.'), k: T('The bigger piece stands in front. It has to move, and then you take what is behind it.'), d: T('One piece steps aside, and the piece behind it attacks.'), x: T('Take the guard away, and what it guarded falls.'), b: T('Their king is shut in behind his own pawns.'), t: T('It has no safe square left, so you can win it in peace.'), g: T('First stop their threat, then think about your own.'), q: T('No check and no capture: a calm move that cannot be answered.'), i: T('Before you take back, there is something stronger.'), a: T('A pawn that becomes a queen is worth more than anything you can take.') };
export const tellOf = (tags) => { for (const k of 'fpkdxbtgqia') if (tags.includes(k)) return TELL[k]; return ''; };

export function parse(text) {
  return text.split('\n').map((l) => { const [id, fen, moves, r, tags] = l.split('|'); return { id, fen: `${fen} 0 1`, moves, r: Number(r), tags }; });
}

export const START = { b0: 600, b1: 800, b2: 1000, b3: 1250, b4: 1500 };
export function state(profile) {
  if (!profile.arena) profile.arena = { r: START[profile.level] || 700, n: 0, log: [], seen: [], best: {} };
  const a = profile.arena;
  if (!a.n) a.r = START[profile.level] || 700; // no rated puzzle yet: it follows the level he picks
  a.log = a.log || []; a.seen = a.seen || []; a.best = a.best || {};
  return a;
}

export const expected = (mine, its) => 1 / (1 + 10 ** ((its - mine) / 400));
// Big steps at first, so the number finds its place within a dozen puzzles; small ones later.
export const step = (n) => (n < 12 ? 64 : n < 40 ? 32 : 20);

export function rate(profile, puzzle, ok, weight = 1) {
  const a = state(profile);
  const before = a.r;
  const by = weight * step(a.n) * ((ok ? 1 : 0) - expected(a.r, puzzle.r));
  a.r = Math.max(300, Math.min(2400, Math.round(a.r + (ok ? Math.max(1, by) : Math.min(-1, by)))));
  a.n += 1;
  a.top = Math.max(a.top || 0, a.n >= 12 ? a.r : 0);
  a.log.push(a.r); if (a.log.length > 200) a.log.splice(0, a.log.length - 200);
  return a.r - before;
}

export function markSeen(profile, id) {
  const a = state(profile);
  a.seen.push(id); if (a.seen.length > 2500) a.seen.splice(0, a.seen.length - 2500);
}

// One puzzle near the wanted difficulty that he has not had lately. Slightly easier than his rating, so about six in ten succeed.
export function pick(pack, { want, tags = '', skip = new Set() }, rnd = Math.random) {
  const pool = pack.filter((p) => !skip.has(p.id) && (!tags || [...tags].some((t) => p.tags.includes(t))));
  const from = pool.length ? pool : pack.filter((p) => !tags || [...tags].some((t) => p.tags.includes(t)));
  for (const width of [60, 120, 240, 500]) {
    const near = from.filter((p) => Math.abs(p.r - want) <= width);
    if (near.length >= 5) return near[Math.floor(rnd() * near.length)];
  }
  return [...from].sort((a, b) => Math.abs(a.r - want) - Math.abs(b.r - want))[Math.floor(rnd() * Math.min(5, from.length))];
}
export const wanted = (profile) => state(profile).r - 150;

/* ---------- the rush ---------- */

export const RUSH = [
  { id: 'm3', minutes: 3, title: T('3 minutes') },
  { id: 'm5', minutes: 5, title: T('5 minutes') },
  { id: 'calm', minutes: 0, title: T('No clock') },
];
export const LIVES = 3;
export const rushWant = (solved) => Math.min(2000, 420 + solved * 38);
export function rushDone(profile, id, score) {
  const a = state(profile);
  const was = a.best[id] || 0;
  if (score > was) a.best[id] = score;
  return { was, best: Math.max(was, score), record: score > was };
}
