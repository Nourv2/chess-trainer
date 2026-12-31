import { t as T } from './i18n.js';
import * as Course from './course.js';
// Openings in depth: every reply people really play in the first ten moves, a sound answer to each, and what he knows of it.
// The trees are in replies.js. A position is one where it is his turn: { i, san, a (the answer we teach), alt (as good), v, book,
// p (how often it comes up when he answers as taught), ply, seq (the moves up to it), next: [{ san, share, to }] }.

export const TURNS = 10; // full moves
export const LAST = TURNS * 2;

const cache = {};
export function parse(id, text) {
  const [root, games, first, ...rows] = text.split('\n');
  const op = Course.opening(id);
  const moves = (s) => (s ? s.split(' ').map((x) => { const [san, share, to] = x.split(':'); return { san, share: Number(share) / 1000, to: Number(to) }; }) : []);
  const pos = rows.map((l, i) => { const [a, alt, v, book, p, next] = l.split('|'); return { i, a, alt: alt ? alt.split(' ') : [], v: Number(v), book: book === '1', p: Number(p) / 1e5, next: moves(next) }; });
  const tree = { id, op, root: root ? root.split(' ') : [], games: Number(games), first: moves(first), pos };
  // The road to each position, and a name for it that stays the same when the tree is built again.
  const walk = (next, seq) => { for (const m of next) { const q = pos[m.to]; if (q.seq) continue; q.seq = [...seq, m.san]; q.ply = q.seq.length; q.key = nameOf(q.seq); walk(q.next, [...q.seq, q.a]); } };
  walk(tree.first, tree.root);
  return tree;
}
function nameOf(seq) { let h = 2166136261; for (const c of seq.join(' ')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

export async function load(id) {
  if (cache[id]) return cache[id];
  const { REPLIES } = await import('./replies.js');
  cache[id] = parse(id, REPLIES[id]);
  return cache[id];
}
export const loaded = (id) => cache[id] || null;

/* ---------- what he knows ---------- */

// For each position: how many times in a row he found the answer at once, and the day it is asked again.
export function state(profile, id) {
  const d = profile.deep || (profile.deep = {});
  return d[id] || (d[id] = {});
}
export const KNOWN = 2;
export const known = (st, q) => Boolean(st[q.key] && st[q.key][0] >= KNOWN);
export const met = (st, q) => Boolean(st[q.key]);
const WAIT = [0, 0, 2, 5, 12, 30]; // days until it is asked again
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // his own day
export const due = (st, q, day = today()) => { const s = st[q.key]; return !s || s[0] < KNOWN || s[1] <= day; };
export function record(profile, id, q, ok, day = today()) {
  const st = state(profile, id); const was = st[q.key] || [0, 0];
  // Asked again before its day and right: it stays where it is, so a known one cannot be pushed up by repeating it.
  const n = ok ? (was[0] >= KNOWN && was[1] > day ? was[0] : Math.min(WAIT.length - 1, was[0] + 1)) : 0;
  st[q.key] = [n, ok && n === was[0] ? was[1] : day + WAIT[n]];
  return n;
}

// How much of what people play he can answer from memory: for every move number, the share of games in which each of
// their moves so far is in the tree (has) and in which he knows each answer so far (can).
export function cover(tree, st) {
  const out = [];
  const first = Math.floor((tree.root.length + (tree.op.side === 'w' ? 1 : 0)) / 2) + 1;
  const go = (next, need, ok) => next.reduce((s, m) => { const q = tree.pos[m.to]; const mine = Math.floor(q.ply / 2) + 1; if (ok && !known(st, q)) return s; return s + m.share * (mine >= need ? 1 : go(q.next, need, ok)); }, 0);
  for (let n = first; n <= TURNS; n++) out.push({ move: n, has: Math.min(1, go(tree.first, n, false)), can: Math.min(1, go(tree.first, n, true)) });
  return out;
}
export function count(tree, st) { return { known: tree.pos.filter((q) => known(st, q)).length, met: tree.pos.filter((q) => met(st, q)).length, all: tree.pos.length }; }
// The share of all games of this opening in which he knows every answer up to his fourth move: one number for the opening.
export const READY = 4;
export const ready = (tree, st) => { const c = cover(tree, st); return (c.find((m) => m.move === READY) || c[c.length - 1]).can; };

/* ---------- what to train next ---------- */

// The position this run is for: something people play often, that he does not know yet, and whose way there he has already met.
export function target(tree, st, rnd = Math.random, under = null) {
  const open = new Map(); // position -> chance to get there
  const inside = (q) => !under || (q.seq.length >= under.length && under.every((s, i) => q.seq[i] === s));
  const go = (next, p, way) => { for (const m of next) { const q = tree.pos[m.to]; const on = !under || q.seq.every((s, i) => i >= under.length || under[i] === s); if (!on) continue; if (inside(q)) open.set(q, Math.max(open.get(q) || 0, p * m.share)); if (way < 9 && (known(st, q) || met(st, q) || !inside(q))) go(q.next, p * m.share, way + 1); } };
  go(tree.first, 1, 0);
  let best = null; let top = -1;
  for (const [q, p] of open) {
    const s = st[q.key]; const need = !s ? 1 : s[0] < KNOWN ? 3.2 : due(st, q) ? 0.8 : 0.02;
    const w = Math.sqrt(p) * need * (0.55 + rnd());
    if (w > top) { top = w; best = q; }
  }
  return best;
}
// One of their replies here: the likely ones more often, the ones he does not know more often still.
export function choose(tree, st, next, rnd = Math.random) {
  const w = next.map((m) => (m.share + 0.03) * (known(st, tree.pos[m.to]) ? 0.4 : met(st, tree.pos[m.to]) ? 2 : 1)); let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < next.length; i++) { r -= w[i]; if (r <= 0) return next[i]; }
  return next[next.length - 1] || null;
}
// The position after these moves, or null when the tree does not hold it. `answered`: his answer has been played as well.
export function find(tree, sans) {
  let next = tree.first; let q = null; let i = tree.root.length;
  if (tree.root.some((s, k) => k < sans.length && sans[k] !== s)) return null;
  if (sans.length < i) return null;
  while (i < sans.length) {
    const m = next.find((x) => x.san === sans[i]); if (!m) return null;
    q = tree.pos[m.to]; i += 1;
    if (i < sans.length) { if (sans[i] !== q.a) return null; i += 1; next = q.next; if (i === sans.length) return { q, next, answered: true }; } else return { q, next: q.next, answered: false };
  }
  return { q: null, next, answered: true };
}

export function often(share) {
  if (share >= 0.995) return T('Nearly everyone plays this here.');
  if (share >= 0.1) return T`${Math.round(share * 100)} in 100 players play this here.`;
  if (share >= 0.01) return T`About ${Math.round(share * 100)} in 100 players play this here.`;
  return T('Rare: fewer than 1 in 100 players play this here.');
}
