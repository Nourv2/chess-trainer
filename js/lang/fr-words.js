// French: the words sentences are built from, and agreement with the piece (la tour, la dame; the others are masculine).
export const NAME = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };
// The first piece named decides: "ta tour en d1" is feminine, "son fou" is not.
export const fem = (v) => { const m = /(pion|cavalier|fou|tour|dame|roi|pièce)/i.exec(String(v)); return Boolean(m) && /tour|dame|pièce/i.test(m[1]); };
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const y = (v) => `${fem(v) ? 'ta' : 'ton'} ${v}`;
const t = (v) => `${fem(v) ? 'sa' : 'son'} ${v}`;
const l = (v) => `${fem(v) ? 'la' : 'le'} ${v}`;
const u = (v) => `${fem(v) ? 'une' : 'un'} ${v}`;
export const w = { y, t, l, u, Y: (v) => up(y(v)), T: (v) => up(t(v)), L: (v) => up(l(v)), U: (v) => up(u(v)) };
export const num = (n, one, many) => `${n} ${Math.abs(Number(n)) < 2 ? one : many}`;
export const words = {
  NAME,
  yours: (p) => `${y(NAME[p.type])} en ${p.square}`,
  theirs: (p) => `${t(NAME[p.type])} en ${p.square}`,
  pts: (n) => num(n, 'point', 'points'),
  worth: (n) => ({ 1: 'un pion', 2: 'deux pions', 3: 'une pièce', 5: 'une tour', 9: 'une dame' }[n] || num(n, 'point', 'points')),
  times: (n) => (n === 1 ? 'une fois' : n === 2 ? 'deux fois' : `${n} fois`),
  list: (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`),
  cap: up,
  side: (c) => (c === 'w' ? 'Blancs' : 'Noirs'),
  theirKing: 'son roi', yourKing: 'ton roi',
};
