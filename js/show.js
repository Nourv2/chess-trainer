// Showing instead of telling. An explanation is turned into frames: each frame is one position
// with arrows and marks on it and one short sentence under it. The page plays the frames on the
// board one after another, so the board carries the explanation and the words are the caption.
//
// A frame: { fen, last: [from, to] | null, shapes: [...], text, tone, move?: { san, captured, promotion, mine } }
// A shape is an arrow { orig, dest, brush }, a ring { orig, brush }, or a mark { orig, mark: 'x' | 'block' }.

import { Chess } from './lib.js';
import { NAME, hanging, material, moveFacts, opp, passed, withTurn } from './analysis.js';
import { reasons } from './coach.js';
import { narrate } from './teach.js';
import { t as T, L as W } from './i18n.js';

const arrow = (orig, dest, brush) => ({ orig, dest, brush });
const ring = (orig, brush) => ({ orig, brush });
const cross = (orig) => ({ orig, mark: 'x' });       // a square the king may not step on
const block = (orig) => ({ orig, mark: 'block' });   // a square one of its own pieces stands on

const FILES = 'abcdefgh';
const xy = (sq) => [FILES.indexOf(sq[0]), Number(sq[1]) - 1];
const sqOf = (x, y) => FILES[x] + (y + 1);
const list = (items) => W.list(items);
const load = (fen) => { try { return new Chess(fen); } catch { return null; } };
const bare = (san) => san.replace(/[+#]/g, '');
const worth = W.worth;

function neighbours(sq) {
  const [x, y] = xy(sq); const out = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if ((dx || dy) && x + dx >= 0 && x + dx < 8 && y + dy >= 0 && y + dy < 8) out.push(sqOf(x + dx, y + dy));
  }
  return out;
}

// The squares strictly between two squares on one line (none when they are not on a line).
function between(a, b) {
  const [ax, ay] = xy(a); const [bx, by] = xy(b);
  if (!(ax === bx || ay === by || Math.abs(bx - ax) === Math.abs(by - ay))) return [];
  const dx = Math.sign(bx - ax); const dy = Math.sign(by - ay); const out = [];
  let x = ax + dx; let y = ay + dy;
  while (x !== bx || y !== by) { out.push(sqOf(x, y)); x += dx; y += dy; }
  return out;
}

const kingOf = (chess, color) => { const k = chess.findPiece({ type: 'k', color }); return k && k[0]; };
const moveOf = (f, mine) => ({ san: f.san, captured: Boolean(f.capture), promotion: f.promotion, mine });

/* ---------- why a position is checkmate ---------- */

// The three ways out of a check, each shown to be closed: take the checking piece, step in between, run.
export function mateFrames(fen, you) {
  const c = load(fen);
  if (!c || !c.isCheckmate()) return [];
  const loser = c.turn(); const winner = opp(loser);
  const mine = winner === you;
  const k = kingOf(c, loser);
  const tone = mine ? 'good' : 'bad';
  const hit = mine ? 'green' : 'red';
  const base = { fen, last: null, tone };
  const frames = [];
  const checkers = c.attackers(k, winner);
  const ch = checkers[0];
  if (!ch) return [];

  let told = null; // the checking piece, once the frame about taking it has been shown
  if (checkers.length > 1) {
    frames.push({ ...base, text: T('Two pieces give check at once, so taking one or blocking one is not enough.'), shapes: checkers.map((s) => arrow(s, k, hit)) });
  } else {
    const type = NAME[c.get(ch).type];
    const next = neighbours(k).includes(ch);
    const guards = c.attackers(ch, winner);
    const others = c.attackers(ch, loser).filter((s) => s !== k);
    if (next && guards.length) {
      frames.push({ ...base, text: mine ? T`Their king cannot take the ${type}: ${W.yours({ type: c.get(guards[0]).type, square: guards[0] })} guards it.` : T`Your king cannot take the ${type}: ${W.theirs({ type: c.get(guards[0]).type, square: guards[0] })} guards it.`, shapes: [arrow(guards[0], ch, 'blue'), ring(ch, hit)] });
      told = ch;
    }
    if (others.length) {
      frames.push({ ...base, text: T`The ${NAME[c.get(others[0]).type]} on ${others[0]} cannot take it either: its own king would still be in check.`, shapes: [ring(others[0], 'yellow'), ring(ch, hit)] });
    } else if (!next) {
      const gap = 'rbq'.includes(c.get(ch).type) ? between(ch, k) : [];
      frames.push({ ...base, text: gap.length ? T`Nothing can take the ${type}, and nothing can step in between.` : T`Nothing can take the ${type}.`, shapes: [arrow(ch, k, hit), ...gap.map((s) => ring(s, 'paleGrey'))] });
    }
  }

  // Where could the king go? With the king lifted off the board, every square next to it is either
  // taken by one of its own pieces or covered.
  const lifted = load(fen);
  lifted.remove(k);
  const own = []; const covered = []; const cover = [];
  for (const n of neighbours(k)) {
    const p = c.get(n);
    if (p && p.color === loser) { own.push(n); continue; }
    if (n === told) continue;
    covered.push(n);
    const by = lifted.attackers(n, winner).find((s) => s !== n);
    if (by) cover.push({ sq: n, by });
  }
  const marks = [...own.map(block), ...covered.map(cross)];
  const lines = cover.filter((x, i) => cover.findIndex((y) => y.by === x.by && y.sq === x.sq) === i).slice(0, 6).map((x) => arrow(x.by, x.sq, 'blue'));
  const coverers = [...new Set(cover.map((x) => x.by))];
  const who = coverers.length === 1 ? (mine ? T`your ${NAME[c.get(coverers[0]).type]} covers` : T`their ${NAME[c.get(coverers[0]).type]} covers`) : mine ? T('your pieces cover') : T('their pieces cover');
  if (own.length && covered.length) {
    frames.push({ ...base, text: T`The king cannot run: its own pieces stand on ${list(own)}, and ${who} ${list(covered)}.`, shapes: [...marks, ...lines] });
  } else if (covered.length) {
    frames.push({ ...base, text: T`The king cannot run: ${who} ${covered.length > 3 ? T('every square next to it') : list(covered)}.`, shapes: [...marks, ...lines] });
  } else if (own.length) {
    frames.push({ ...base, text: T('The king cannot run: its own pieces stand on every square next to it.'), shapes: marks });
  }
  frames.push({ ...base, text: mine ? T('Checkmate. Attacked, and no way out.') : T('Checkmate. Their attack leaves no way out.'), shapes: [...checkers.map((s) => arrow(s, k, hit)), ...marks] });
  return frames;
}

/* ---------- one move of the learner's, with its reasons ---------- */

// What to notice on the board before the move is played.
function leadFrames(f) {
  const before = { fen: f.fenBefore, last: null };
  const c = load(f.fenBefore);
  if (f.mate && c) {
    const k = kingOf(c, f.them);
    return [{ ...before, tone: 'info', text: T`The target is their king on ${k}.`, shapes: [ring(k, 'red')] }];
  }
  if (f.parriedMate) {
    const t = f.theirMatesBefore[0];
    const out = [{ ...before, tone: 'bad', text: T`Danger: they threaten ${bare(t.san)}, checkmate.`, shapes: [arrow(t.from, t.to, 'red')] }];
    const pass = load(withTurn(f.fenBefore, f.them));
    let m = null;
    try { m = pass && pass.move({ from: t.from, to: t.to, promotion: 'q' }); } catch { m = null; }
    if (m) {
      out.push({ fen: pass.fen(), last: [t.from, t.to], tone: 'bad', text: T`If you ignore it: ${bare(t.san)}, and your king has no way out.`, shapes: [arrow(t.from, t.to, 'red')], move: { san: m.san, captured: Boolean(m.captured), mine: false } });
      out.push({ ...before, tone: 'info', text: T('So that has to be stopped first. Your move.'), shapes: [arrow(t.from, t.to, 'red')] });
    }
    return out;
  }
  const s = f.saved.find((x) => x.how !== 'tempo');
  if (s) {
    return [{ ...before, tone: 'bad', text: T`Your ${NAME[s.type]} on ${s.square} is under attack.`, shapes: [ring(s.square, 'yellow'), ...s.attackers.slice(0, 2).map((a) => arrow(a.square, s.square, 'red'))] }];
  }
  if (f.capture && f.capture.net > 0 && c && c.get(f.capture.square)) {
    const sq = f.capture.square; const name = NAME[f.capture.type];
    if (!f.capture.defended) return [{ ...before, tone: 'info', text: T`Look at their ${name} on ${sq}: nothing defends it.`, shapes: [ring(sq, 'green')] }];
    const guards = c.attackers(sq, f.them).slice(0, 2);
    return [{ ...before, tone: 'info', text: T`Their ${name} on ${sq} is defended, but not well enough.`, shapes: [ring(sq, 'green'), ...guards.map((g) => arrow(g, sq, 'red'))] }];
  }
  return [];
}

// After a move that stops a checkmate: why the threat no longer works.
function parryFrames(f, still, go) {
  const t = f.theirMatesBefore[0];
  if (f.capture && f.to === t.from) return [{ ...still, tone: 'good', text: T('That takes the piece that was going to give checkmate.'), shapes: [go, ring(f.to, 'green')] }];
  const c = load(f.fenAfter);
  let m = null;
  try { m = c.move({ from: t.from, to: t.to, promotion: 'q' }); } catch { m = null; }
  if (!m) return [{ ...still, tone: 'good', text: T`That stops it: ${bare(t.san)} is no longer possible.`, shapes: [go] }];
  const fen = c.fen();
  const last = [t.from, t.to];
  if (!c.isCheck()) return [{ fen, last, tone: 'good', text: T`If they try ${bare(m.san)} now, it is not even check.`, shapes: [arrow(t.from, t.to, 'red')] }];
  const outs = c.moves({ verbose: true });
  const o = outs.find((x) => x.to === t.to) || outs.find((x) => x.piece === 'k') || outs[0];
  if (!o) return [{ ...still, tone: 'good', text: T('That stops the checkmate.'), shapes: [go] }];
  const text = o.to === t.to ? T`If they try ${bare(m.san)} now, you take the ${NAME[m.promotion || m.piece]}.`
    : o.piece === 'k' ? T`If they try ${bare(m.san)} now, your king steps to ${o.to}.`
      : T`If they try ${bare(m.san)} now, you block with ${bare(o.san)}.`;
  return [{ fen, last, tone: 'good', text, shapes: [arrow(t.from, t.to, 'red'), arrow(o.from, o.to, 'green')] }];
}

function myMove(f, extra, opts) {
  const out = opts.lead === false ? [] : leadFrames(f);
  const go = arrow(f.from, f.to, 'green');
  const played = { fen: f.fenAfter, last: [f.from, f.to], tone: 'good', move: moveOf(f, true) };
  const still = { fen: f.fenAfter, last: [f.from, f.to] };
  if (f.mate) {
    out.push({ ...played, text: T`You play ${f.san}. Check.`, shapes: [go] });
    out.push(...mateFrames(f.fenAfter, f.me));
    return out;
  }
  const rs = reasons(f, extra).slice(0, out.length > 1 ? 2 : 3);
  // The piece that was in danger is circled where it stands now.
  const shapesOf = (r) => (r.kind === 'saved' ? (f.saved[0] && f.saved[0].square === f.from ? [ring(f.to, 'green')] : r.shapes) : r.shapes);
  const first = rs[0] && rs[0].kind !== 'defence' && T`You play ${f.san}. ${rs[0].text}`.length <= 112 ? rs.shift() : null;
  out.push({ ...played, text: first ? T`You play ${f.san}. ${first.text}` : T`You play ${f.san}.`, shapes: first ? [go, ...shapesOf(first)] : [go] });
  for (const r of rs) {
    if (r.kind === 'defence') out.push(...parryFrames(f, still, go));
    else out.push({ ...still, tone: 'good', text: r.text, shapes: [go, ...shapesOf(r)] });
  }
  if (!first && !rs.length) out.push({ ...still, tone: 'info', text: extra.only ? T('This is the move that decides the game: every other move gives away much of what you have.') : T('A quiet move: it keeps every piece safe and improves the position a little.'), shapes: [go] });
  return out;
}

// A move shown without its reasons: one sentence saying what it does.
export function plainMove(fen, uci, you) {
  const f = moveFacts(fen, uci);
  const n = f && narrate(fen, uci, you);
  if (!n) return null;
  const mine = f.me === you;
  const brush = mine ? 'green' : 'red';
  const shapes = [arrow(f.from, f.to, brush), ...(f.fork ? f.fork.targets.map((t) => arrow(f.to, t.square, brush)) : [])];
  let text = n.text;
  const quiet = text === T`You play ${f.san}.`;
  // A move of his own that leaves something to be taken says so, with the taker drawn.
  if (mine && !f.mate && f.newHanging.length) {
    const h = f.newHanging[0];
    text += T` That leaves your ${NAME[h.type]} on ${h.square} to be taken.`;
    shapes.push(arrow(h.taker.square, h.square, 'red'));
  }
  // A quiet move of his own gets its reason when there is room, so a line played out is not just a list of moves.
  if (mine && quiet) {
    const r = reasons(f)[0];
    if (r && text.length + r.text.length <= 112) { text += ` ${r.text}`; shapes.push(...r.shapes.filter((x) => x.dest)); }
  }
  return {
    fen: f.fenAfter, last: [f.from, f.to], move: moveOf(f, mine), text, shapes,
    tone: mine ? (f.newHanging.length && !f.mate ? 'bad' : 'good') : f.capture || f.check ? 'bad' : 'info',
    mate: f.mate,
  };
}

/* ---------- a line of moves ---------- */

// What a line came to, counted in material against the position it started from. A capture still
// waiting where the line stops is counted too, and said: the pieces are never counted in mid-trade.
export function verdictFrame(startFen, endFen, you, last = null, tail = true) {
  const a = load(startFen); const b = load(endFen);
  if (!a || !b || b.isGameOver()) return null;
  const them = opp(you);
  const mover = b.turn();
  const now = (material(b, you) - material(b, them)) - (material(a, you) - material(a, them));
  const loose = tail ? hanging(endFen, opp(mover))[0] || null : null;
  const d = now + (loose ? (mover === you ? 1 : -1) * loose.gain : 0);
  const count = d > 0 ? T`you come out ${worth(d)} ahead` : d < 0 ? T`you come out ${worth(-d)} behind` : T('nobody has won anything');
  const shapes = [];
  let text = T`Count the pieces: ${count}.`;
  if (loose && mover === them) {
    text = T`The taking is not over: their ${NAME[loose.taker.type]} takes your ${NAME[loose.type]} on ${loose.square} next. Count the pieces after that: ${count}.`;
    shapes.push(arrow(loose.taker.square, loose.square, 'red'));
  } else if (loose) {
    text = T`The taking is not over: you take their ${NAME[loose.type]} on ${loose.square} next. Count the pieces after that: ${count}.`;
    shapes.push(arrow(loose.taker.square, loose.square, 'green'));
  }
  return { fen: endFen, last, tone: d > 0 ? 'good' : d < 0 ? 'bad' : 'info', text, shapes, verdict: true };
}

// A line played from a position. opts: { why: explain the learner's first move with its reasons,
// lead: start with what to notice, mateIn, verdict: end with the material count, base: the position
// the count is made against (defaults to the start) }.
export function lineFrames(fen, ucis, you, opts = {}) {
  const frames = [];
  let cur = fen; let last = null; let explained = !opts.why; let mated = false;
  for (const u of ucis || []) {
    const f = moveFacts(cur, u);
    if (!f) break;
    if (f.me === you && !explained) {
      explained = true;
      frames.push(...myMove(f, { mateIn: opts.mateIn || 0, only: Boolean(opts.only) }, opts));
    } else {
      const p = plainMove(cur, u, you);
      if (!p) break;
      frames.push(p);
      if (f.mate) frames.push(...mateFrames(f.fenAfter, you));
    }
    cur = f.fenAfter; last = [f.from, f.to]; mated = f.mate;
  }
  if (opts.verdict && frames.length && !mated) {
    const v = verdictFrame(opts.base || fen, cur, you, last);
    if (v) frames.push(v);
  }
  return frames;
}

// The opponent's move and what it changed, from whatChanged()'s lines and shapes.
export function changeFrames(fenBefore, uci, you, changed) {
  const p = plainMove(fenBefore, uci, you);
  if (!p) return [];
  const out = [{ fen: fenBefore, last: null, tone: 'info', text: T('The position before their move.'), shapes: [] }, p];
  const lines = (changed && changed.lines) || [];
  lines.slice(0, 3).forEach((text, i) => out.push({ fen: p.fen, last: p.last, tone: changed.hasThreat ? 'bad' : changed.hasChance ? 'good' : 'info', text, shapes: i === 0 ? changed.shapes : changed.shapes.slice(1) }));
  return out;
}

/* ---------- a line written in the learner's own words ---------- */

const WORDS = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n', horse: 'n', king: 'k', pawn: 'p' };
const PIECE_WORD = '(?:queen|rook|bishop|knight|horse|king|pawn)s?';
const TOKENS = new RegExp(
  `\\b([a-h][1-8])\\s*(?:${PIECE_WORD}\\s*)?(?:to|takes|captures|x|-|\\u2013|>|\\u2192)\\s*(?:on\\s+)?([a-h][1-8])(?:=?([qrbn]))?(?![a-z0-9])`
  + '|\\b(o-o-o|0-0-0)(?![a-z0-9-])|\\b(o-o|0-0)(?![a-z0-9-])|\\b(castl(?:e|es|ed|ing))\\b'
  + '|\\b(queen|rook|bishop|knight|horse|king|pawn)s?\\b'
  + '|\\b([kqrbn]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[qrbn])?)[+#]?(?![a-z0-9])', 'gi');

function tokenize(text) {
  const out = [];
  let m;
  TOKENS.lastIndex = 0;
  while ((m = TOKENS.exec(text))) {
    const raw = m[0];
    if (m[1]) out.push({ kind: 'pair', from: m[1].toLowerCase(), to: m[2].toLowerCase(), promo: m[3] && m[3].toLowerCase(), raw, strict: true });
    else if (m[4]) out.push({ kind: 'castle', long: true, raw });
    else if (m[5]) out.push({ kind: 'castle', long: false, raw });
    else if (m[6]) out.push({ kind: 'castle', long: /^\s*(long|queen\s?side)/i.test(text.slice(TOKENS.lastIndex, TOKENS.lastIndex + 14)), word: true, raw });
    else if (m[7]) out.push({ kind: 'piece', type: WORDS[m[7].toLowerCase()], raw });
    else {
      const t = m[8];
      const pair = t.match(/^([a-h][1-8])x?([a-h][1-8])([qrbn])?$/i);
      if (/^[a-h][1-8]$/i.test(t)) out.push({ kind: 'sq', sq: t.toLowerCase(), raw });
      else if (pair) out.push({ kind: 'pair', from: pair[1].toLowerCase(), to: pair[2].toLowerCase(), promo: pair[3] && pair[3].toLowerCase(), raw, strict: true });
      else out.push({ kind: 'san', text: t, raw, strict: true });
    }
  }
  return out;
}

const sanTries = (t) => {
  const bare = t.replace(/[+#]/g, '');
  const promo = (s) => s.replace(/=?([qrbn])$/i, (x, p) => (/[1-8]=?[qrbn]$/i.test(s) && /^[a-h]?x?[a-h][18]/i.test(s.replace(/=?[qrbn]$/i, '')) ? `=${p.toUpperCase()}` : x));
  const lower = bare.toLowerCase();
  const out = [bare];
  if (/^[a-h]x/.test(lower) || /^[a-h][1-8]/.test(lower)) out.push(promo(lower));          // a pawn move or capture
  if (/^[kqrbn]/.test(lower)) out.push(lower[0].toUpperCase() + lower.slice(1));            // a piece move typed in small letters
  return [...new Set(out)];
};

// Reads a line of moves out of a sentence and plays it from fen as far as it is legal.
// Understands "d3 to f1", "d1 rook to f1", "bishop takes c2", "Qxf1", "nf3", "e4" and castling.
// Returns { fen, moves: [{ uci, san, fenBefore, fenAfter }], stop, strict }.
// stop: null, or { kind: 'turn', uci, san, fen, mover } (a move for the side that is not to move),
// { kind: 'illegal', text, from?, to?, blocker? } or { kind: 'unclear', text }.
export function parseLine(text, fen) {
  const tokens = tokenize(String(text || ''));
  const moves = []; let cur = fen; let stop = null; let piece = null; let strict = 0;
  const find = (pos, t, j) => {
    const ms = pos.moves({ verbose: true });
    const promoOk = (x, want) => !x.promotion || x.promotion === (want || 'q');
    if (t.kind === 'castle') return { m: ms.find((x) => (t.long ? x.san.startsWith('O-O-O') : x.san.startsWith('O-O') && !x.san.startsWith('O-O-O'))), used: 1 };
    if (t.kind === 'pair') return { m: ms.find((x) => x.from === t.from && x.to === t.to && promoOk(x, t.promo)), used: 1, want: { from: t.from, to: t.to } };
    if (t.kind === 'san') {
      for (const s of sanTries(t.text)) {
        const c = load(pos.fen());
        try { const mv = c.move(s); if (mv) return { m: mv, used: 1 }; } catch { /* try the next spelling */ }
      }
      return { m: null, used: 1, want: { san: t.text } };
    }
    // a square: the start of "from, to" when a piece stands on it and another square follows
    let k = j + 1; let mid = null;
    while (tokens[k] && tokens[k].kind === 'piece') { mid = tokens[k].type; k += 1; }
    const nxt = tokens[k];
    if (nxt && nxt.kind === 'sq' && pos.get(t.sq) && !piece) {
      return { m: ms.find((x) => x.from === t.sq && x.to === nxt.sq && promoOk(x)), used: k - j + 1, want: { from: t.sq, to: nxt.sq } };
    }
    let c = ms.filter((x) => x.to === t.sq && promoOk(x));
    if (piece) c = c.filter((x) => x.piece === piece);
    else if (c.length > 1 && c.filter((x) => x.piece === 'p').length === 1) c = c.filter((x) => x.piece === 'p'); // "e4" is the pawn
    if (c.length > 1) return { m: null, used: 1, unclear: T`more than one piece can go to ${t.sq}` };
    return { m: c[0] || null, used: 1, want: { to: t.sq, type: piece || mid } };
  };
  for (let j = 0; j < tokens.length && moves.length < 14;) {
    const t = tokens[j];
    const pos = load(cur);
    if (!pos || pos.isGameOver()) break;
    if (t.kind === 'piece') { piece = t.type; j += 1; continue; }
    if (t.kind === 'castle' && t.word && !pos.moves().some((s) => s.startsWith('O-O'))) { piece = 'r'; j += 1; continue; } // "my castle" is a rook
    const r = find(pos, t, j);
    if (r.m) {
      const before = cur;
      const c = load(cur);
      const mv = c.move({ from: r.m.from, to: r.m.to, promotion: r.m.promotion });
      cur = c.fen();
      moves.push({ uci: mv.from + mv.to + (mv.promotion || ''), san: mv.san, fenBefore: before, fenAfter: cur });
      if (t.strict) strict += 1;
      piece = null; j += r.used;
      continue;
    }
    if (r.unclear) { stop = { kind: 'unclear', text: r.unclear }; break; }
    // Not possible for the side to move. Is it a move for the other side (a threat, or a turn skipped)?
    const flip = load(passed(cur));
    const alt = flip ? find(flip, t, j) : null;
    if (alt && alt.m) {
      stop = { kind: 'turn', uci: alt.m.from + alt.m.to + (alt.m.promotion || ''), san: alt.m.san, fen: cur, flipped: flip.fen(), mover: flip.turn() };
      if (t.strict) strict += 1;
      break;
    }
    const w = r.want || {};
    const p = w.from ? pos.get(w.from) : null;
    if (w.from && !p) stop = { kind: 'illegal', from: w.from, to: w.to, text: T`there is no piece on ${w.from} at that point` };
    else if (w.from) {
      const gap = 'rbq'.includes(p.type) ? between(w.from, w.to) : [];
      const blocker = gap.find((s) => pos.get(s));
      stop = { kind: 'illegal', from: w.from, to: w.to, blocker: blocker || null,
        text: blocker ? T`the ${NAME[p.type]} on ${w.from} cannot reach ${w.to}: the ${NAME[pos.get(blocker).type]} on ${blocker} is in the way`
          : pos.isCheck() ? T`the side to move is in check there, and ${w.from} to ${w.to} does not answer the check`
            : T`the ${NAME[p.type]} on ${w.from} cannot go to ${w.to} there` };
    } else if (w.to) stop = { kind: 'illegal', to: w.to, text: w.type ? T`no ${NAME[w.type]} can go to ${w.to} at that point` : T`nothing can go to ${w.to} at that point` };
    else stop = { kind: 'illegal', text: T`${t.raw.trim()} is not possible at that point` };
    break;
  }
  return { fen, moves, stop, strict };
}

// The parse that follows the sentence furthest, tried from each position it could be about.
export function parseBest(text, fens) {
  let best = null;
  for (const fen of fens) {
    if (!fen) continue;
    const p = parseLine(text, fen);
    const score = p.moves.length + (p.stop && p.stop.kind === 'turn' ? 0.5 : 0);
    if (!best || score > best.score) best = { ...p, score };
  }
  return best;
}

// Whether a typed sentence is a line of moves to be shown (and not a word that happens to look like a square).
export function isLine(text, p) {
  if (!p || (!p.moves.length && !(p.stop && p.stop.kind === 'turn'))) return false;
  if (p.strict > 0 || p.moves.length >= 2) return true;
  return /\b(what if|if (i|he|she|they|we)|i (play|go|move|take)|(he|she|they) (plays?|goes?|moves?|takes?)|after|then|instead|how about|what about|why not)\b/i.test(text);
}

// The frames for a line the learner described, ending where his line stops being possible.
export function saidFrames(p, you, opts = {}) {
  const frames = [];
  let last = null; let mated = false;
  for (const mv of p.moves) {
    const f = plainMove(mv.fenBefore, mv.uci, you);
    if (!f) break;
    frames.push(f);
    if (f.mate) { frames.push(...mateFrames(mv.fenAfter, you)); mated = true; }
    last = f.last;
  }
  const end = p.moves.length ? p.moves[p.moves.length - 1].fenAfter : p.fen;
  const s = p.stop;
  if (opts.verdict !== false && p.moves.length > 1 && !mated) {
    const v = verdictFrame(opts.base || p.fen, end, you, last, !(s && s.kind === 'turn'));
    if (v) frames.push(v);
  }
  if (s && s.kind === 'turn') {
    const f = moveFacts(s.flipped, s.uci);
    const theirs = s.mover !== you;
    const prize = f && f.capture ? (theirs ? T`your ${NAME[f.capture.type]}` : T`their ${NAME[f.capture.type]}`) : '';
    const takes = f && f.capture
      ? (f.capture.net > 0 ? T`${f.san} would win ${prize}` : (theirs ? T`${f.san} would take ${prize}, and you can take back` : T`${f.san} would take ${prize}, and they can take back`))
      : T`${s.san} is possible next`;
    const whose = theirs ? T('it is your move here, not theirs') : T('it is their move here, not yours');
    frames.push({
      fen: end, last, tone: theirs && f && f.capture && f.capture.net > 0 ? 'bad' : 'info',
      text: `${T`Wait: ${whose}.`} ${theirs ? T('But the threat is real') : T('But it is a real threat')}: ${takes}.`,
      shapes: [arrow(s.uci.slice(0, 2), s.uci.slice(2, 4), theirs ? 'red' : 'green')], threat: s,
    });
  } else if (s) {
    const shapes = [];
    if (s.from) shapes.push(ring(s.from, 'yellow'));
    if (s.blocker) shapes.push(ring(s.blocker, 'red'));
    if (s.to) shapes.push(cross(s.to));
    frames.push({ fen: end, last, tone: 'hint', text: `${p.moves.length ? T('The line stops here') : T('That does not work')}: ${s.text}.`, shapes });
  }
  else if (opts.verdict !== false && p.moves.length === 1 && !mated) {
    const v = verdictFrame(opts.base || p.fen, end, you, last);
    if (v) frames.push(v);
  }
  return frames;
}

// Frames from steps the AI coach asks for: each step may play one move, point with arrows, circle squares
// and carries one caption. Returns { frames, report } where report says what each step did, for the coach.
export function stepFrames(fen, steps, you) {
  const frames = []; const report = [];
  let cur = fen; let last = null;
  const sq = (s) => { const t = String(s || '').trim().toLowerCase(); return /^[a-h][1-8]$/.test(t) ? t : null; };
  for (const step of (Array.isArray(steps) ? steps : []).slice(0, 8)) {
    const caption = String((step && step.caption) || '').trim().slice(0, 160);
    const shapes = [];
    let move = null; let tone = 'info'; let told = '';
    if (step && step.move) {
      const p = parseLine(String(step.move), cur);
      if (!p.moves.length) {
        report.push({ move: String(step.move), legal: false, note: T('Not a legal move at this point, so the steps stop here. It is ') + (load(cur) && load(cur).turn() === you ? 'the student' : 'the opponent') + ' to move.' });
        break;
      }
      const mv = p.moves[0];
      const f = plainMove(cur, mv.uci, you);
      move = f.move; last = f.last; tone = f.tone; told = f.text;
      shapes.push(...f.shapes);
      cur = mv.fenAfter;
      report.push({ move: mv.san, legal: true, what: f.text });
    } else report.push({ still: true });
    for (const a of (step && Array.isArray(step.arrows) ? step.arrows : []).slice(0, 6)) {
      const t = String(a || '').toLowerCase().replace(/[^a-h1-8]/g, '');
      if (sq(t.slice(0, 2)) && sq(t.slice(2, 4)) && t.slice(0, 2) !== t.slice(2, 4)) shapes.push(arrow(t.slice(0, 2), t.slice(2, 4), 'blue'));
    }
    for (const s of (step && Array.isArray(step.squares) ? step.squares : []).slice(0, 8)) if (sq(s)) shapes.push(ring(sq(s), 'yellow'));
    frames.push({ fen: cur, last, tone, text: caption || told || T('Look here.'), shapes, ...(move ? { move } : {}) });
  }
  const end = load(cur);
  if (end && end.isCheckmate()) frames.push(...mateFrames(cur, you));
  return { frames, report, fen: cur };
}
