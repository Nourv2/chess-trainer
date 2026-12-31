// The mistakes beginners really make in the first moves, to be punished.
//
// Each one was played many times in the public-domain games of the Lichess database, and an engine confirmed that the
// last move of the line throws the game away and that the answer keeps a clear advantage. No page, no engine here.

import { t as T } from './i18n.js';
import { Chess } from './lib.js';

export const MOVES = 8;      // his moves in one go
export const NEED = 62;      // chances to win he must still have at the end

export const THEMES = {
  queen: { title: T('The queen comes out too early'), why: T('A queen that comes out alone is a target: you attack it, or win it, while your own pieces come out.'), rule: T('When their queen comes out early, ask: can I attack it with a move that also develops a piece?') },
  loose: { title: T('Something is left unguarded'), why: T('It stood on a square you could reach, and nothing guarded it well enough.'), rule: T('After every move of theirs: did it land on a square I can take?') },
  trap: { title: T('A piece with no way back'), why: T('A piece far from home with no safe square is lost, even when nothing attacks it yet. A pawn is enough to win it.'), rule: T('When a piece comes close to you, count the squares it can go back to.') },
  weak: { title: T('The square next to the king'), why: T('In the opening, f7 and f2 are guarded by the king alone. Two of your pieces aiming there is one too many.'), rule: T('Early on, count who looks at f7 (or f2): yours against theirs.') },
  king: { title: T('The way to the king is open'), why: T('Moving the pawns beside the king opens a line to him. A queen check from the side also hits something else, and that something falls.'), rule: T('When the pawns beside their king move, look at every queen check.') },
  early: { title: T('An attack with nothing behind it'), why: T('They gave something up for an attack that one or two pieces cannot carry. Take it, stay calm, and you are simply ahead.'), rule: T('When they sacrifice early, look for the mate. No mate? Then take.') },
  missed: { title: T('They miss what you threaten'), why: T('They looked at their own plan and not at your best move.'), rule: T('Look at your checks and captures on every move: they will not always see them coming.') },
};

// [id, theme, the moves up to and with the mistake]
export const ITEMS = [
  ['queen1', 'queen', 'e4 d5 Qg4'],
  ['queen2', 'queen', 'e4 e5 Nf3 Qh4'],
  ['queen3', 'queen', 'e4 e5 d4 exd4 Qxd4 Nc6 Qc3'],
  ['queen4', 'queen', 'e4 d5 exd5 Qxd5 Nc3 Qc6'],
  ['queen5', 'queen', 'e4 e5 Nc3 Qh4'],
  ['queen6', 'queen', 'e4 e5 Qf3 Nc6 Bc4 Nf6 g4'],
  ['queen7', 'queen', 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Qb3'],
  ['queen8', 'queen', 'e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2 Qg6 Bf3 Bf5'],
  ['loose1', 'loose', 'e4 e5 Nf3 Nc6 Bc4 Bc5 Ng5'],
  ['loose2', 'loose', 'e4 d5 Bc4'],
  ['loose3', 'loose', 'e4 Nf6 e5 Ng4'],
  ['loose4', 'loose', 'e4 e5 Nf3 Nc6 Nxe5'],
  ['loose5', 'loose', 'd4 g5'],
  ['loose6', 'loose', 'e4 e5 Nf3 Nf6 Nxe5 d6 Ng4'],
  ['loose7', 'loose', 'e4 e5 Nf3 Nc6 Bb5 Nd4 Nxe5'],
  ['loose8', 'loose', 'e4 e5 Qh5 Bc5'],
  ['trap1', 'trap', 'e4 e5 d4 Nc6 d5 Nd4'],
  ['trap2', 'trap', 'e4 c5 Bb5 a6 Ba4'],
  ['trap3', 'trap', 'e4 e5 Nf3 Nc6 d4 d6 d5 Na5'],
  ['trap4', 'trap', 'e4 c5 Bc4 Nf6 e5 Ne4'],
  ['trap5', 'trap', 'e4 e5 Nf3 d5 Nc3 d4 Nd5'],
  ['trap6', 'trap', 'e4 d5 Nc3 d4 Nd5 e6 Nf4 e5 Nd5'],
  ['weak1', 'weak', 'e4 e5 Qh5 Nc6 Bc4 Nf6'],
  ['weak2', 'weak', 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nd4'],
  ['weak3', 'weak', 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qf3 d5'],
  ['weak4', 'weak', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 h6'],
  ['weak5', 'weak', 'e4 e5 Nf3 d6 Bc4 Bg4 h3 Bxf3 Qxf3 f6'],
  ['weak6', 'weak', 'e4 c5 Nf3 d6 Bc4 Bg4'],
  ['king1', 'king', 'e4 e5 f4 f6 fxe5 fxe5'],
  ['king2', 'king', 'e4 e5 f4 d6 fxe5'],
  ['king3', 'king', 'e4 e5 f4 d6 f5'],
  ['king4', 'king', 'e4 e5 Qh5 g6'],
  ['king5', 'king', 'e4 e5 d4 Qh4 g3'],
  ['king6', 'king', 'e4 e5 d4 Nf6 dxe5 Nxe4 f3'],
  ['king7', 'king', 'e4 d5 Nf3 dxe4 Ne5 f6'],
  ['king8', 'king', 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 f6'],
  ['early1', 'early', 'e4 e5 Bc4 Nf6 Bxf7+'],
  ['early2', 'early', 'e4 e5 Bc4 Bc5 Bxf7+'],
  ['early3', 'early', 'e4 e5 Nf3 Bc5 Bc4 Bxf2+'],
  ['early4', 'early', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 Nxf7'],
  ['early5', 'early', 'e4 e5 Bc4 Nf6 g4'],
  ['early6', 'early', 'e4 e5 Nf3 g5'],
  ['missed1', 'missed', 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6'],
  ['missed2', 'missed', 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7'],
  ['missed3', 'missed', 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4 Nxf7'],
  ['missed4', 'missed', 'd4 d5 c4 Nf6 cxd5 Nxd5 e4 Nb4'],
  ['missed5', 'missed', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Nf6'],
  ['missed6', 'missed', 'e4 e5 Nf3 d6 d4 Bg4 dxe5 dxe5'],
].map(([id, theme, moves]) => ({ id, theme, moves: moves.split(' ') }));

// The position before the mistake, the mistake itself, and the side that punishes it.
export function position(item) {
  const c = new Chess();
  for (const san of item.moves.slice(0, -1)) c.move(san);
  const before = c.fen(); const m = c.move(item.moves[item.moves.length - 1]);
  return { before, uci: m.from + m.to + (m.promotion || ''), san: m.san, you: c.turn() };
}

const book = (profile) => profile.punish || (profile.punish = {});
export const isWon = (profile, id) => Boolean((book(profile)[id] || [])[1]);
export const won = (profile) => ITEMS.filter((x) => isWon(profile, x.id)).length;
export function note(profile, id, ok, now = Date.now()) { const was = book(profile)[id] || [0, 0, 0]; book(profile)[id] = [was[0] + 1, was[1] + (ok ? 1 : 0), now]; }

// The next one: those not punished yet, tried longest ago first; when all are done, the oldest comes back.
// The kinds take turns, so that the kind does not give the answer away.
export function next(profile, skip = null, theme = null, rnd = Math.random) {
  const pool = ITEMS.filter((x) => x.id !== skip && (!theme || x.theme === theme));
  const open = pool.filter((x) => !isWon(profile, x.id)); const from = open.length ? open : pool;
  const last = (x) => (book(profile)[x.id] || [0, 0, 0])[2];
  return [...from].map((x) => ({ x, k: last(x), r: rnd() })).sort((a, b) => a.k - b.k || a.r - b.r)[0]?.x || null;
}
