// The bot ladder. Ratings are labels on this site's own scale: rough guides, not measured Chess.com ratings.
//
// A plain engine cannot play like a beginner, so each bot looks at a handful of candidate moves
// from a shallow search and then errs the way people do:
//   miss     chance of overlooking the one clearly best move (a free piece, a tactic, the only defence)
//   blunder  chance per move of playing something that loses real ground
//   temp     how loosely it picks among the reasonable moves (higher = sloppier)
//   depth    how far ahead it looks

import { Chess } from './lib.js';
import { hanging, mateThreats, scoreToCp, winPct } from './analysis.js';
import { t as T } from './i18n.js';

export const BOTS = [
  { elo: 250, name: T('Pip'), blurb: T('Just learned the moves. Gives pieces away and misses free ones.'), blunder: 0.208, miss: 0.62, temp: 8, depth: 2 },
  { elo: 400, name: T('Moss'), blurb: T('Leaves something hanging most games.'), blunder: 0.156, miss: 0.5, temp: 7, depth: 2 },
  { elo: 550, name: T('Juno'), blurb: T('Takes what is free about half the time.'), blunder: 0.13, miss: 0.39, temp: 6, depth: 2 },
  { elo: 700, name: T('Bram'), blurb: T('Develops sensibly, blunders under pressure.'), blunder: 0.111, miss: 0.3, temp: 5, depth: 3 },
  { elo: 850, name: T('Odette'), blurb: T('Spots most one-move tactics.'), blunder: 0.091, miss: 0.22, temp: 4, depth: 3 },
  { elo: 1000, name: T('Kit'), blurb: T('Rarely hangs a piece outright. Punishes yours.'), blunder: 0.078, miss: 0.16, temp: 3.5, depth: 4 },
  { elo: 1150, name: T('Soren'), blurb: T('Solid basics and simple tactics.'), blunder: 0.065, miss: 0.1, temp: 3, depth: 5 },
  { elo: 1300, name: T('Tamsin'), blurb: T('Sees most two-move tactics.'), blunder: 0.04, miss: 0.05, temp: 2.5, depth: 6 },
  { elo: 1450, name: T('Ravi'), blurb: T('A steady club beginner.'), blunder: 0.03, miss: 0.03, temp: 2, depth: 7 },
  { elo: 1600, name: T('Ingrid'), blurb: T('Punishes loose play quickly.'), blunder: 0.02, miss: 0.01, temp: 1.5, depth: 8 },
  { elo: 1800, name: T('Lucan'), blurb: T('A strong club player.'), blunder: 0.012, miss: 0, temp: 1, depth: 9 },
  { elo: 2000, name: T('Vesper'), blurb: T('Expert strength.'), blunder: 0.006, miss: 0, temp: 0.7, depth: 10 },
];

// Plays the engine's best move: used for checkmate drills, where the defence should be perfect.
export const FULL_STRENGTH = { elo: 3000, name: T('Engine'), blurb: T('Best defence, for drills.'), full: true, movetime: 250 };

const uciOf = (m) => m.from + m.to + (m.promotion || '');

function sample(weights, rnd) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
  return weights.length - 1;
}

// In the opening people follow habits: centre pawns, knights and bishops out, castle.
// This nudges the choice among reasonable moves the same way (in winning-chance points).
function habit(legal, uci) {
  const m = legal.find((x) => uciOf(x) === uci);
  if (!m) return 0;
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 5;
  if (m.piece === 'p') return 'de'.includes(m.to[0]) ? 4 : 'ah'.includes(m.from[0]) ? -5 : 'bg'.includes(m.from[0]) ? -3 : 0;
  if (m.piece === 'n' || m.piece === 'b') return '18'.includes(m.from[1]) ? ('ah'.includes(m.to[0]) ? -2 : 4) : -1;
  if (m.piece === 'k') return -6;
  if (m.piece === 'r') return -4;
  return m.captured ? 0 : -3; // early queen trips
}

// After the opening people still want something from a move. Among moves that are about equally good, this prefers
// one that does something (a check, a better square, an open file, a passed pawn) to a piece stepping back and forth.
function purpose(chess, legal, uci, mine) {
  const m = legal.find((x) => uciOf(x) === uci);
  if (!m) return 0;
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 5;
  const last = mine[mine.length - 1]; const prior = mine[mine.length - 2];
  let v = 0;
  if (last && last.to === m.from && !m.captured) v -= last.from === m.to ? 22 : 3; // straight back, or the same piece again
  if (prior && prior.from === m.to && prior.piece === m.piece && !m.captured) v -= 10;
  if (m.san.includes('+')) v += 1;
  if (m.captured) v += 2;
  const up = m.color === 'w' ? 1 : -1;
  const ahead = (sq) => (m.color === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
  const pieces = chess.board().flat().filter(Boolean);
  const quietBoard = pieces.filter((x) => x.type !== 'p' && x.type !== 'k').length <= 4;
  if (m.piece === 'p') {
    const f = m.to.charCodeAt(0);
    const free = !pieces.some((x) => x.type === 'p' && x.color !== m.color && Math.abs(x.square.charCodeAt(0) - f) <= 1 && (Number(x.square[1]) - Number(m.to[1])) * up > 0);
    v += free ? 1 + ahead(m.to) / 2 : 0;
  } else if (m.piece === 'n' || m.piece === 'b') {
    const mid = (sq) => 3.5 - Math.max(Math.abs(sq.charCodeAt(0) - 100.5), Math.abs(Number(sq[1]) - 4.5));
    v += ahead(m.from) === 1 ? 4 : mid(m.to) - mid(m.from);
  } else if (m.piece === 'r') {
    const pawnsOn = (sq) => pieces.filter((x) => x.type === 'p' && x.color === m.color && x.square[0] === sq[0]).length;
    v += (pawnsOn(m.to) ? 0 : 2) - (pawnsOn(m.from) ? 0 : 2) + (ahead(m.to) === 7 ? 2 : 0);
  } else if (m.piece === 'k') v += quietBoard ? 1 : -4;
  return v;
}

// A second way of playing, the way many casual players do: go for cheap tricks. The queen comes
// out early at f7 or f2 (the four-move checkmate), knights jump in next to it, and any move that
// threatens mate or attacks something loose is preferred to quiet development.
export const TRICKY_BLURB = T('Plays for cheap tricks: an early queen, threats against your weakest square, and mate threats whenever it can make one.');
const TRICK_BOOK = {
  w: ['e2e4', 'f1c4', 'd1h5', 'h5f3', 'd1f3', 'g1f3', 'f3g5'],
  b: ['e7e5', 'f8c5', 'd8h4', 'h4f6', 'd8f6', 'g8f6', 'f6g4'],
};

// How much a trick-player likes a move, in winning-chance points on top of the engine's view.
function trickBonus(fen, uci, me) {
  const c = new Chess(fen);
  let m;
  try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return 0; }
  const after = c.fen();
  const them = me === 'w' ? 'b' : 'w';
  let bonus = 0;
  if (c.isCheck()) bonus += 3;
  else if (mateThreats(after, me).length) bonus += 8;
  const before = new Set(hanging(fen, them).map((h) => h.square));
  if (hanging(after, them).some((h) => !before.has(h.square))) bonus += 4;
  if (m.captured) bonus += 2;
  return bonus;
}

// search(fen, opts) is Engine.search; resolves the chosen move in UCI form.
// style: 'steady' (the default) or 'tricky'. mine: the bot's own moves so far, in chess.js's detailed form.
export async function chooseMove(search, fen, bot, rnd = Math.random, style = 'steady', mine = []) {
  const here = new Chess(fen);
  const legal = here.moves({ verbose: true }).filter((m) => !m.promotion || m.promotion === 'q');
  if (!legal.length) return null;
  if (legal.length === 1) return uciOf(legal[0]);
  if (bot.full) return (await search(fen, { movetime: bot.movetime })).bestmove;

  const res = await search(fen, { depth: bot.depth, multipv: Math.min(12, legal.length) });
  // Beyond a clear win the scale of winning chances goes flat, so the engine's own order adds a little on top:
  // a mate comes before a big advantage, and a bigger advantage before a smaller one.
  const grade = (sc) => winPct(scoreToCp(sc)) + (sc.mate != null ? Math.sign(sc.mate) * (sc.mate > 0 ? Math.max(2, 14 - sc.mate) : 4) : Math.max(-8, Math.min(8, sc.cp / 250)));
  let cands = res.lines.filter((l) => !l.uci[4] || l.uci[4] === 'q').map((l) => ({ uci: l.uci, win: grade(l.score) })).sort((a, b) => b.win - a.win);
  if (!cands.length) return res.bestmove || uciOf(legal[0]);

  const tricky = style === 'tricky';
  // A checkmate in one move is seen more often the stronger the player: about half the time at the bottom, always from 1450 up.
  const mate = res.lines.find((l) => l.score.mate === 1);
  if (mate) { if (rnd() < Math.min(1, 0.4 + bot.elo / 2400)) return mate.uci; cands = cands.filter((c) => c.uci !== mate.uci); if (!cands.length) return mate.uci; }
  const me = fen.split(' ')[1];
  const moveNumber = Number(fen.split(' ')[5]) || 1;
  // A trick-player never overlooks its own checkmate.
  if (tricky && res.lines[0] && res.lines[0].score.mate === 1) return res.lines[0].uci;
  if (tricky && moveNumber <= 8 && rnd() < 0.85) {
    // The scripted start, as long as the move is there to play and does not simply lose something.
    // A scripted move the engine did not list among its candidates is looked at on its own.
    for (const u of TRICK_BOOK[me]) {
      if (!legal.some((m) => uciOf(m) === u)) continue;
      let c = cands.find((x) => x.uci === u);
      if (!c) {
        const one = (await search(fen, { depth: bot.depth, searchmoves: [u] })).lines[0];
        if (!one) continue;
        c = { uci: u, win: grade(one.score) };
      }
      if (cands[0].win - c.win <= 18) return u;
    }
  }

  if (cands.length > 1 && cands[0].win - cands[1].win >= 15 && rnd() < bot.miss) cands = cands.slice(1);
  const base = cands[0].win;

  if (rnd() < bot.blunder) {
    const bad = cands.filter((c) => base - c.win >= 12 && base - c.win <= 45);
    if (bad.length) return bad[Math.floor(rnd() * bad.length)].uci;
    const unseen = legal.filter((m) => !cands.some((c) => c.uci === uciOf(m)));
    if (unseen.length) return uciOf(unseen[Math.floor(rnd() * unseen.length)]);
  }
  const fine = cands.filter((c) => base - c.win <= (tricky ? 14 : 10));
  const opening = moveNumber <= 10;
  const lean = (c) => (tricky ? trickBonus(fen, c.uci, me) : (opening ? habit(legal, c.uci) : 0) + purpose(here, legal, c.uci, mine) * (opening ? 0.2 : 0.8));
  return fine[sample(fine.map((c) => Math.exp((c.win + lean(c) - base) / Math.max(bot.temp, tricky ? 3 : 0.1))), rnd)].uci;
}
