// Spanish: the words sentences are built from, and agreement with the piece (la torre, la dama; the others are masculine).
export const NAME = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' };
export const fem = (v) => { const m = /(peón|caballo|alfil|torre|dama|rey|pieza)/i.exec(String(v)); return Boolean(m) && /torre|dama|pieza/i.test(m[1]); };
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const y = (v) => `tu ${v}`;
const t = (v) => `su ${v}`;
const l = (v) => `${fem(v) ? 'la' : 'el'} ${v}`;
const u = (v) => `${fem(v) ? 'una' : 'un'} ${v}`;
export const w = { y, t, l, u, Y: (v) => up(y(v)), T: (v) => up(t(v)), L: (v) => up(l(v)), U: (v) => up(u(v)) };
export const num = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;
export const words = {
  NAME,
  yours: (p) => `tu ${NAME[p.type]} de ${p.square}`,
  theirs: (p) => `su ${NAME[p.type]} de ${p.square}`,
  pts: (n) => num(n, 'punto', 'puntos'),
  worth: (n) => ({ 1: 'un peón', 2: 'dos peones', 3: 'una pieza', 5: 'una torre', 9: 'una dama' }[n] || num(n, 'punto', 'puntos')),
  times: (n) => (n === 1 ? 'una vez' : `${n === 2 ? 'dos' : n} veces`),
  list: (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`),
  cap: up,
  side: (c) => (c === 'w' ? 'blancas' : 'negras'),
  theirKing: 'su rey', yourKing: 'tu rey',
};
