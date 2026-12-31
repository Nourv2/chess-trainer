// Position analysis without an engine: who attacks what, what is hanging,
// which tactic a move creates. Everything the coach says is built from these facts.

import { Chess } from './lib.js';
import { L as W } from './i18n.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const NAME = W.NAME; // piece names in the language in use
const ORDER = { p: 1, n: 3, b: 3.1, r: 5, q: 9, k: 100 }; // cheapest attacker captures first
const FILES = 'abcdefgh';
const DIRS = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
};

export const opp = (c) => (c === 'w' ? 'b' : 'w');
const xy = (sq) => [FILES.indexOf(sq[0]), Number(sq[1]) - 1];
const sqOf = (x, y) => (x < 0 || x > 7 || y < 0 || y > 7 ? null : FILES[x] + (y + 1));

/* ---------- win chances (Lichess formula) ---------- */

export function scoreToCp(score) {
  if (!score) return 0;
  if (score.mate !== undefined && score.mate !== null) {
    return score.mate > 0 ? 10000 - score.mate * 10 : -10000 - score.mate * 10;
  }
  return score.cp || 0;
}
export const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
export function classifyDrop(drop) {
  if (drop >= 15) return 'blunder';
  if (drop >= 10) return 'mistake';
  if (drop >= 5) return 'inaccuracy';
  return 'good';
}

/* ---------- basic helpers ---------- */

// Same position with the other side to move (a "pass"), used to ask "what if they moved again?".
export function withTurn(fen, color) {
  const p = fen.split(' ');
  if (p[1] === color) return fen;
  p[1] = color;
  p[3] = '-';
  return p.join(' ');
}

function tryLoad(fen) {
  try { return new Chess(fen); } catch { return null; }
}

function kingSquare(chess, color) {
  const found = chess.findPiece({ type: 'k', color });
  return found && found[0];
}

// True when the side that is NOT to move is in check (an impossible position after a "pass").
function passIsIllegal(chess) {
  const them = opp(chess.turn());
  const k = kingSquare(chess, them);
  return !k || chess.isAttacked(k, chess.turn());
}

// The same position with the other side to move, or null when that is not a possible position
// (the side that would be passing is in check). Used to ask what a side could do with a free move.
export function passed(fen) {
  const chess = tryLoad(fen);
  if (!chess) return null;
  const flip = tryLoad(withTurn(fen, opp(chess.turn())));
  return !flip || passIsIllegal(flip) ? null : flip.fen();
}

export function material(chess, color) {
  let total = 0;
  for (const row of chess.board()) for (const c of row) if (c && c.color === color) total += VAL[c.type];
  return total;
}

function capturesOn(chess, sq) {
  const out = [];
  for (const from of chess.attackers(sq, chess.turn())) {
    for (const m of chess.moves({ square: from, verbose: true })) {
      if (m.to === sq && m.captured && m.captured !== 'k' && (!m.promotion || m.promotion === 'q')) out.push(m);
    }
  }
  return out;
}

// Static exchange evaluation: material the side to move nets by starting captures on sq (0 if not worth it).
export function see(chess, sq) {
  const caps = capturesOn(chess, sq);
  if (!caps.length) return 0;
  const m = caps.reduce((a, b) => (ORDER[b.piece] < ORDER[a.piece] ? b : a));
  return Math.max(0, seeForced(chess, m));
}

// Net material for the mover if this exact capture is played and both sides then trade sensibly.
export function seeForced(chess, m) {
  let gain = VAL[m.captured] + (m.promotion ? VAL[m.promotion] - 1 : 0);
  chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  gain -= see(chess, m.to);
  chess.undo();
  return gain;
}

// Material won by playing this capture (null when the move is not a capture).
export function captureNet(fen, uci) {
  const chess = tryLoad(fen);
  if (!chess) return null;
  const m = chess.moves({ square: uci.slice(0, 2), verbose: true }).find((x) => x.to === uci.slice(2, 4) && (x.promotion || '') === (uci[4] || ''));
  return m && m.captured ? seeForced(chess, m) : null;
}

// Material `you` gains over a line (negative: loses), counted once the taking is done: a winning
// capture still waiting where the line stops is added for whoever is to move there.
export function settledNet(fen, ucis, you) {
  const chess = tryLoad(fen);
  if (!chess) return 0;
  const them = opp(you);
  const start = material(chess, you) - material(chess, them);
  for (const u of ucis || []) { try { chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } }
  let net = material(chess, you) - material(chess, them) - start;
  if (!chess.isGameOver()) {
    const mover = chess.turn();
    const pending = hanging(chess.fen(), opp(mover))[0];
    if (pending) net += (mover === you ? 1 : -1) * pending.gain;
  }
  return net;
}

// Pieces of `color` the other side can win material on, assuming the other side moves next.
export function hanging(fen, color) {
  const chess = tryLoad(withTurn(fen, opp(color)));
  if (!chess || passIsIllegal(chess)) return [];
  const out = [];
  for (const row of chess.board()) {
    for (const c of row) {
      if (!c || c.color !== color || c.type === 'k') continue;
      const takers = capturesOn(chess, c.square);
      if (!takers.length) continue;
      const gain = see(chess, c.square);
      if (gain <= 0) continue;
      const cheapest = takers.reduce((a, b) => (ORDER[b.piece] < ORDER[a.piece] ? b : a));
      out.push({
        square: c.square,
        type: c.type,
        gain,
        attackers: takers.map((t) => ({ square: t.from, type: t.piece })),
        taker: { square: cheapest.from, type: cheapest.piece },
        defenders: chess.attackers(c.square, color).map((s) => ({ square: s, type: chess.get(s).type })),
      });
    }
  }
  return out.sort((a, b) => b.gain - a.gain);
}

// Checkmates `color` could deliver at once if it were their move.
export function mateThreats(fen, color) {
  const chess = tryLoad(withTurn(fen, color));
  if (!chess || passIsIllegal(chess)) return [];
  return chess.moves({ verbose: true }).filter((m) => m.san.endsWith('#')).map((m) => ({ san: m.san, from: m.from, to: m.to }));
}

/* ---------- rays (pins, skewers, discovered attacks) ---------- */

function rayPieces(chess, from, dx, dy, limit = 2) {
  const out = [];
  let [x, y] = xy(from);
  const passed = [];
  for (;;) {
    x += dx; y += dy;
    const sq = sqOf(x, y);
    if (!sq) break;
    const p = chess.get(sq);
    if (p) {
      out.push({ square: sq, type: p.type, color: p.color, passed: [...passed] });
      if (out.length >= limit) break;
    }
    passed.push(sq);
  }
  return out;
}

// Would capturing `target` with a piece worth `attackerVal` gain material? (target undefended, or worth more)
function profitable(chess, attackerSq, target) {
  const flipped = tryLoad(withTurn(chess.fen(), chess.get(attackerSq).color));
  if (!flipped) return false;
  const m = flipped.moves({ square: attackerSq, verbose: true }).find((mv) => mv.to === target.square && mv.captured);
  if (!m) return VAL[target.type] > VAL[chess.get(attackerSq).type];
  if (m.captured === 'k') return true;
  return seeForced(flipped, m) > 0;
}

function lineTactics(chess, sq, me) {
  const piece = chess.get(sq);
  const out = { pins: [], skewers: [] };
  if (!piece || !DIRS[piece.type]) return out;
  for (const [dx, dy] of DIRS[piece.type]) {
    const [first, second] = rayPieces(chess, sq, dx, dy);
    if (!first || !second || first.color === me || second.color === me) continue;
    if (first.type === 'k') {
      const bare = new Chess(chess.fen()); bare.remove(first.square); // once the king has stepped aside: is the one behind him guarded?
      if (second.type !== 'p' && (VAL[second.type] > VAL[piece.type] || !bare.attackers(second.square, second.color).length)) out.skewers.push({ front: first, back: second });
    } else if (second.type === 'k') {
      if (first.type !== 'p') out.pins.push({ pinned: first, behind: second, absolute: true });
    } else if (VAL[second.type] > VAL[first.type]) {
      if (first.type !== 'p' && VAL[second.type] > VAL[piece.type]) out.pins.push({ pinned: first, behind: second, absolute: false });
    } else if (VAL[first.type] > VAL[second.type] && VAL[first.type] > VAL[piece.type] && second.type !== 'p') {
      out.skewers.push({ front: first, back: second });
    }
  }
  return out;
}

function discovered(before, after, m, me) {
  const out = [];
  for (const row of after.board()) {
    for (const c of row) {
      if (!c || c.color !== me || !DIRS[c.type] || c.square === m.to) continue;
      for (const [dx, dy] of DIRS[c.type]) {
        const [hit] = rayPieces(after, c.square, dx, dy, 1);
        if (!hit || hit.color === me || !hit.passed.includes(m.from)) continue;
        const [was] = rayPieces(before, c.square, dx, dy, 1);
        if (was && was.square === hit.square) continue;
        if (hit.type === 'k' || profitable(after, c.square, hit)) out.push({ slider: { square: c.square, type: c.type }, target: { square: hit.square, type: hit.type } });
      }
    }
  }
  return out;
}

/* ---------- everything worth knowing about one move ---------- */

const HOME = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } };
const CENTRE = ['e4', 'd4', 'e5', 'd5'];

export function moveFacts(fenBefore, mv) {
  const before = tryLoad(fenBefore);
  if (!before) return null;
  const me = before.turn();
  const them = opp(me);
  const work = new Chess(fenBefore);
  let m;
  try { m = work.move(typeof mv === 'string' && mv.length <= 5 && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv) ? { from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] } : mv); } catch { return null; }
  if (!m) return null;
  const after = work;
  const fenAfter = after.fen();
  const moveNumber = Number(fenBefore.split(' ')[5]) || 1;

  const f = {
    fenBefore, fenAfter, me, them, san: m.san, uci: m.from + m.to + (m.promotion || ''),
    piece: m.piece, from: m.from, to: m.to, promotion: m.promotion || null, moveNumber,
    mate: after.isCheckmate(), check: after.isCheck(), stalemate: after.isStalemate(),
    castle: m.isKingsideCastle() || m.isQueensideCastle(),
  };

  f.checkers = f.check ? after.attackers(kingSquare(after, them), me).map((s) => ({ square: s, type: after.get(s).type })) : [];

  // What was already true before the move.
  f.myHangBefore = hanging(fenBefore, me);
  f.theirHangBefore = hanging(fenBefore, them);
  f.theirMatesBefore = mateThreats(fenBefore, them);
  f.materialLead = material(before, me) - material(before, them);

  // The capture itself.
  if (m.captured) {
    const defended = m.isEnPassant() ? false : before.attackers(m.to, them).length > 0;
    f.capture = { type: m.captured, net: seeForced(new Chess(fenBefore), m), defended, square: m.to };
  }

  // After the move: my pieces they can win, their pieces I threaten, mates either way.
  f.myHangAfter = hanging(fenAfter, me);
  f.theirHangAfter = f.mate ? [] : hanging(fenAfter, them);
  f.myMatesNext = f.mate ? [] : mateThreats(fenAfter, me);
  f.theirMatesNow = f.mate ? [] : mateThreats(fenAfter, them);

  const track = (sq) => (sq === m.from ? m.to : sq);
  f.saved = f.myHangBefore.filter((h) => !f.myHangAfter.some((a) => a.square === track(h.square))).map((h) => ({
    ...h,
    how: h.square === m.from ? 'moved'
      : m.captured && h.attackers.some((a) => a.square === m.to) ? 'captured'
        : f.check ? 'tempo'
          : h.attackers.some((a) => DIRS[a.type] && between(a.square, h.square).includes(m.to)) ? 'blocked'
            : after.attackers(h.square, me).length > before.attackers(h.square, me).length ? 'defended' : 'safe',
  }));
  f.stillHanging = f.myHangAfter.filter((a) => f.myHangBefore.some((h) => track(h.square) === a.square && h.square !== m.from));
  f.newHanging = f.myHangAfter.filter((a) => !f.myHangBefore.some((h) => track(h.square) === a.square)).map((a) => {
    let why = 'other';
    if (a.square === m.to) why = 'moved-into-attack';
    else if (before.attackers(a.square, me).includes(m.from) && !after.attackers(a.square, me).includes(m.to)) why = 'removed-defender';
    else if (a.attackers.some((t) => DIRS[t.type] && between(t.square, a.square).includes(m.from))) why = 'opened-line';
    return { ...a, why };
  });
  // A piece that was hanging and moved to another attacked square is still a give-away.
  for (const a of f.myHangAfter) {
    if (a.square === m.to && f.myHangBefore.some((h) => h.square === m.from) && !f.newHanging.some((n) => n.square === a.square)) {
      f.newHanging.push({ ...a, why: 'moved-into-attack' });
    }
  }

  f.newThreats = f.theirHangAfter.filter((t) => !f.theirHangBefore.some((b) => b.square === t.square));
  f.parriedMate = f.theirMatesBefore.length > 0 && f.theirMatesNow.length === 0;

  // Tactics created by the move (only if the piece that makes them isn't simply lost).
  const moverSafe = !f.myHangAfter.some((h) => h.square === m.to);
  if (!f.mate && moverSafe) {
    const flipped = tryLoad(withTurn(fenAfter, me));
    if (flipped) {
      const targets = [];
      for (const cap of flipped.moves({ square: m.to, verbose: true })) {
        if (!cap.captured || targets.some((t) => t.square === cap.to)) continue;
        if (cap.captured === 'k') targets.push({ square: cap.to, type: 'k' });
        else if (cap.captured === 'p') continue; // a pawn is not worth a fork
        else if (VAL[cap.captured] > VAL[m.promotion || m.piece] || seeForced(flipped, cap) > 0) targets.push({ square: cap.to, type: cap.captured });
      }
      if (targets.length >= 2) f.fork = { targets: targets.sort((a, b) => (b.type === 'k') - (a.type === 'k') || VAL[b.type] - VAL[a.type]) };
    }
    const lines = lineTactics(after, m.to, me);
    if (lines.pins.length) f.pin = lines.pins[0];
    if (lines.skewers.length) f.skewer = lines.skewers[0];
  }
  if (!f.mate) {
    const disc = discovered(before, after, m, me);
    if (disc.length) f.discovered = disc[0];
  }

  // Opening habits.
  f.develops = Boolean(moveNumber <= 15 && HOME[me][m.piece] && HOME[me][m.piece].includes(m.from));
  f.centrePawn = m.piece === 'p' && moveNumber <= 6 && CENTRE.includes(m.to);
  f.evenTrade = Boolean(f.capture && f.capture.net === 0 && f.capture.type !== 'p');
  return f;
}

function between(a, b) {
  const [ax, ay] = xy(a); const [bx, by] = xy(b);
  const dx = Math.sign(bx - ax); const dy = Math.sign(by - ay);
  if (!((ax === bx) || (ay === by) || Math.abs(bx - ax) === Math.abs(by - ay))) return [];
  const out = [];
  let x = ax + dx; let y = ay + dy;
  while (x !== bx || y !== by) { out.push(sqOf(x, y)); x += dx; y += dy; }
  return out;
}

/* ---------- questions about one square (the "ping") ---------- */

export function squareFacts(fen, sq) {
  const chess = tryLoad(fen);
  if (!chess) return null;
  const piece = chess.get(sq);
  const info = (s) => ({ square: s, type: chess.get(s).type });
  if (!piece) {
    return { square: sq, empty: true, white: chess.attackers(sq, 'w').map(info), black: chess.attackers(sq, 'b').map(info) };
  }
  const me = piece.color; const them = opp(me);
  const out = {
    square: sq, type: piece.type, color: me,
    attackers: chess.attackers(sq, them).map(info),
    defenders: chess.attackers(sq, me).map(info),
    danger: hanging(fen, me).find((h) => h.square === sq) || null,
    attacks: [], guards: [],
  };
  if (!out.danger && piece.type !== 'k' && out.attackers.length && chess.turn() === me && chess.isCheck()) {
    // In check the move cannot be handed over to see what they would take, so it is judged from the attackers alone.
    const takers = out.defenders.length ? out.attackers.filter((a) => a.type !== 'k') : out.attackers;
    const cheapest = takers.length ? takers.reduce((a, b) => (VAL[b.type] < VAL[a.type] ? b : a)) : null;
    const gain = !cheapest ? 0 : out.defenders.length ? VAL[piece.type] - VAL[cheapest.type] : VAL[piece.type];
    if (gain > 0) out.danger = { square: sq, type: piece.type, gain, taker: cheapest, attackers: out.attackers, defenders: out.defenders, held: true };
  }
  const mine = tryLoad(withTurn(fen, me));
  if (mine && !passIsIllegal(mine)) {
    for (const m of mine.moves({ square: sq, verbose: true })) {
      if (m.captured && !out.attacks.some((a) => a.square === m.to)) out.attacks.push({ square: m.to, type: m.captured, wins: seeForced(mine, m) });
    }
  }
  if (piece.type !== 'k') {
    const without = new Chess(fen);
    without.remove(sq);
    const fenWithout = without.fen();
    const beforeHang = hanging(fen, me);
    for (const h of hanging(fenWithout, me)) {
      if (!beforeHang.some((b) => b.square === h.square) && chess.attackers(h.square, me).includes(sq)) out.guards.push({ square: h.square, type: h.type });
    }
  }
  return out;
}

/* ---------- habits over a whole game ---------- */

// history: verbose chess.js moves for the whole game; color: the learner's colour.
export function openingHabits(history, color) {
  const mine = history.filter((m) => m.color === color);
  const first = (n) => mine.slice(0, n);
  const developed = new Set();
  let castledAt = null; let queenMoves = 0;
  mine.forEach((m, i) => {
    if (HOME[color][m.piece] && HOME[color][m.piece].includes(m.from)) developed.add(m.from);
    if (castledAt === null && (m.isKingsideCastle() || m.isQueensideCastle())) castledAt = i + 1;
    if (i < 8 && m.piece === 'q') queenMoves += 1;
  });
  const developedBy10 = new Set(first(10).filter((m) => HOME[color][m.piece] && HOME[color][m.piece].includes(m.from)).map((m) => m.from)).size;
  return {
    longEnough: mine.length >= 12,
    minorsOutBy10: developedBy10,
    castledBy12: castledAt !== null && castledAt <= 12,
    earlyQueen: queenMoves >= 2,
    clean: developedBy10 >= 3 && castledAt !== null && castledAt <= 12 && queenMoves < 2,
  };
}

/* ---------- a short forced mate, proved move by move ---------- */

// Looks for a mate in at most three that starts with a check. Every defence is tried, so what it finds is certain;
// within its time it may miss one, and then says nothing. only: test just this first move (in squares).
export function forcedMate(fen, { only = null, ms = 1500 } = {}) {
  const c = new Chess(fen); const end = Date.now() + ms;
  const uci = (m) => m.from + m.to + (m.promotion || '');
  const matesNow = () => c.moves({ verbose: true }).find((m) => m.san.endsWith('#')) || null;
  // true when the side to move mates in at most n moves; null when the time is over
  const wins = (n) => {
    if (Date.now() > end) return null;
    if (matesNow()) return true;
    if (n < 2) return false;
    const ms2 = c.moves({ verbose: true }).sort((a, b) => b.san.endsWith('+') - a.san.endsWith('+'));
    for (const m of ms2) {
      c.move(m); const ok = holds(n - 1); c.undo();
      if (ok === null) return null;
      if (ok) return true;
    }
    return false;
  };
  // true when no answer of the defender avoids mate in at most n more moves
  const holds = (n) => {
    const answers = c.moves({ verbose: true });
    if (!answers.length) return c.isCheckmate();
    for (const a of answers) { c.move(a); const w = wins(n); c.undo(); if (w === null) return null; if (!w) return false; }
    return true;
  };
  const first = c.moves({ verbose: true }).filter((m) => (only ? uci(m) === only : /[+#]$/.test(m.san)));
  for (const n of [1, 2, 3]) {
    for (const m of first) {
      c.move(m); const ok = n === 1 ? c.isCheckmate() : holds(n - 1); c.undo();
      if (ok === null) return null;
      if (ok) return { uci: uci(m), san: m.san, n };
    }
  }
  return null;
}
