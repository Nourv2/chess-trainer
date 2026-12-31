// Turns position facts into plain-language coaching. No engine-speak, and no claim
// that is not backed by a fact from analysis.js or a line from the engine.

import { Chess } from './lib.js';
import { NAME, VAL, moveFacts, hanging, squareFacts, withTurn, opp, passed, see } from './analysis.js';
import { t as T, L as W } from './i18n.js';

export const RULES = {
  hung_piece: T('Before you let go of a piece, check that the square it lands on is safe.'),
  moved_defender: T('Before moving a piece, ask what it was guarding.'),
  ignored_threat: T('Start every move with one question: what does their last move attack?'),
  bad_trade: T('Count before you capture: what do I give, and what do I get?'),
  missed_capture: T('Take free material. Look at every capture before you move.'),
  missed_mate: T('Checks first. Look at every check: one of them might be mate.'),
  allowed_mate: T('Before you move, look at every check your opponent would have.'),
  allowed_fork: T('Before you move, look at where their knights and queen can jump next.'),
  allowed_tactic: T('Before you move, run through their checks, captures and threats.'),
  missed_tactic: T('Look for one move that makes two threats at once.'),
  stalemate: T('When you are far ahead, check that their king still has a move before you play.'),
  other: T('Run the blunder check on every move: their checks, their captures, their threats.'),
};

export const TAG_LABEL = {
  hung_piece: T('Left a piece hanging'),
  moved_defender: T('Moved a defender away'),
  ignored_threat: T('Ignored a threat'),
  bad_trade: T('Bad trade'),
  missed_capture: T('Missed a free capture'),
  missed_mate: T('Missed checkmate'),
  allowed_mate: T('Allowed checkmate'),
  allowed_fork: T('Allowed a fork'),
  allowed_tactic: T('Allowed a tactic'),
  missed_tactic: T('Missed a tactic'),
  stalemate: T('Stalemated a won game'),
  other: T('Other slip'),
};

export const GIVEAWAYS = ['hung_piece', 'moved_defender', 'ignored_threat', 'bad_trade'];

// The words sentences are built from come from the language in use: see i18n.js.
const { pts, yours, theirs, cap, list } = W;
const arrow = (orig, dest, brush) => ({ orig, dest, brush });
const circle = (orig, brush) => ({ orig, brush });

/* ---------- why a move is good (the mover is "you") ---------- */

// Does one of these pieces fall whatever they answer? Every legal reply is tried.
function cannotSave(f, targets) {
  const all = new Chess(f.fenAfter).moves({ verbose: true });
  return all.every((r) => {
    const c = new Chess(f.fenAfter); c.move(r);
    if (r.to === f.to) return false; // they take the piece that attacks
    const at = targets.filter((t) => t.type !== 'k').map((t) => (t.square === r.from ? r.to : t.square));
    if (c.isCheck()) return at.some((s) => c.moves({ verbose: true }).some((m) => m.to === s && m.captured)); // their check comes first
    return hanging(c.fen(), f.them).some((h) => at.includes(h.square));
  });
}

export function reasons(f, extra = {}) {
  const out = [];
  const add = (kind, text, rule, shapes = []) => out.push({ kind, text, rule, shapes });
  const mover = { type: f.promotion || f.piece, square: f.to };

  if (f.mate) { add('mate', T('It is checkmate: their king is attacked and has no way out.'), RULES.missed_mate); return out; }
  if (extra.mateIn > 1) add('mate', T`It forces checkmate in ${extra.mateIn} moves.`, RULES.missed_mate);

  if (f.parriedMate) {
    const t = f.theirMatesBefore[0];
    add('defence', T`It stops checkmate. They were threatening ${t.san}.`, RULES.ignored_threat, [arrow(t.from, t.to, 'red')]);
  }

  if (f.capture) {
    const c = f.capture; const level = f.materialLead + c.net;
    if (extra.retake && c.net > 0) add('capture', level === 0 ? T('You take back, and material is level again.') : T('You take back what they took.'), RULES.missed_capture, [circle(c.square, 'green')]);
    else if (c.net > 0 && f.materialLead < 0 && level === 0) add('capture', T('You win back what you had lost: material is level again.'), RULES.missed_capture, [circle(c.square, 'green')]);
    else if (c.net > 0 && f.materialLead < 0 && level < 0) add('capture', T('You win back a part of what you had lost.'), RULES.missed_capture, [circle(c.square, 'green')]);
    else if (c.net > 0 && !c.defended) add('capture', T`It wins a free ${NAME[c.type]}: nothing was defending it.`, RULES.missed_capture, [circle(c.square, 'green')]);
    else if (c.net > 0) add('capture', T`It wins material. You take a ${NAME[c.type]}, and even after they recapture you come out ${pts(c.net)} ahead.`, RULES.bad_trade, [circle(c.square, 'green')]);
    else if (f.evenTrade && f.materialLead >= 2) add('trade', T('It is an even trade while you are ahead in material, which brings a simple win closer.'), T('When you are ahead, trade pieces.'));
    else if (f.evenTrade) add('trade', T`It is an even trade: a ${NAME[f.piece]} for a ${NAME[c.type]}.`, RULES.bad_trade);
    else if (c.net === 0 && c.type === 'p') add('trade', c.defended ? T('It trades a pawn for a pawn: material stays level, and a line opens for your pieces.') : T('It takes a pawn, and what they can take back is worth the same.'), RULES.bad_trade);
  }

  if (f.fork) {
    const names = f.fork.targets.map((t) => (t.type === 'k' ? W.theirKing : theirs(t)));
    add('fork', cannotSave(f, f.fork.targets) ? T`It is a fork: ${yours(mover)} attacks ${list(names)} at the same time, and they can only save one.` : T`It is a double attack: ${yours(mover)} attacks ${list(names)} at the same time.`, RULES.missed_tactic,
      f.fork.targets.map((t) => arrow(f.to, t.square, 'green')));
  }
  if (f.skewer) {
    const front = f.skewer.front.type === 'k' ? W.theirKing : theirs(f.skewer.front);
    add('skewer', cannotSave(f, [f.skewer.front, f.skewer.back]) ? T`It is a skewer: ${front} must move out of the way, and then ${theirs(f.skewer.back)} falls.` : T`It is a skewer: ${front} is attacked, and ${theirs(f.skewer.back)} stands behind on the same line.`, RULES.missed_tactic,
      [arrow(f.to, f.skewer.back.square, 'green')]);
  }
  if (f.pin) {
    const behind = f.pin.behind.type === 'k' ? W.theirKing : theirs(f.pin.behind);
    add('pin', f.pin.absolute
      ? T`It pins ${theirs(f.pin.pinned)} to ${behind}: that piece cannot leave the line, because its king would be in check.`
      : T`It pins ${theirs(f.pin.pinned)}: if it moves, you take ${behind}.`,
    T('A pinned piece is a weak defender. Attack it again.'), [arrow(f.to, f.pin.behind.square, 'green')]);
  }
  if (f.discovered) {
    const target = f.discovered.target.type === 'k' ? W.theirKing : theirs(f.discovered.target);
    add('discovered', T`Moving this piece uncovers ${yours(f.discovered.slider)}, which now attacks ${target}.`, RULES.missed_tactic,
      [arrow(f.discovered.slider.square, f.discovered.target.square, 'green')]);
  }

  for (const s of f.saved.slice(0, 1)) {
    const by = list(s.attackers.slice(0, 2).map(theirs));
    const how = { moved: T('This moves it to safety.'), captured: T('This removes the attacker.'), tempo: T('This gives check, so they have no time to take it.'), blocked: T('This blocks the attack.'), defended: T('This defends it.'), safe: T('After this move it can no longer be won.') }[s.how];
    add('saved', T`${cap(yours(s))} was under attack from ${by}. ${how}`, T('When a piece is attacked: move it, defend it, block the attack, or take the attacker.'), [circle(s.square, 'yellow')]);
  }

  if (!f.mate && f.myMatesNext.length && !f.check) add('threat', T`It threatens checkmate with ${f.myMatesNext[0].san}.`, RULES.missed_mate);
  else if (f.newThreats.length && !f.capture && !out.some((r) => ['fork', 'skewer', 'pin', 'discovered'].includes(r.kind))) {
    const t = f.newThreats[0];
    add('threat', t.defenders.length ? T`It threatens ${theirs(t)}, which is not defended well enough.` : T`It threatens ${theirs(t)}, which has no defender.`, T('A threat they must answer gives you the next move for free.'), [arrow(t.taker.square, t.square, 'green')]);
  }

  if (f.castle) add('castle', T('Castling tucks your king behind its pawns and brings a rook towards the centre.'), T('Castle early.'));
  if (f.develops) add('develop', T('It brings a new piece into the game.'), T('In the opening, move every knight and bishop once before moving any piece twice.'));
  if (f.centrePawn && !f.capture) add('centre', f.from[1] !== (f.me === 'w' ? '2' : '7') ? T('The pawn moves on and takes space in the centre.') : T('It claims the centre and opens lines for your bishop and queen.'), T('Fight for the centre with pawns.'));
  if (f.promotion) add('promotion', T`The pawn becomes a ${NAME[f.promotion]}.`, T('Passed pawns must be pushed.'));
  if (!out.length && f.check) add('check', T('It gives check, so they have to deal with that first.'), RULES.missed_mate);
  // No tactic and no opening job: say what the move does for the position, from what is on the board.
  if (!out.length || out.every((r) => r.kind === 'develop')) for (const q of quietReasons(f)) add('position', q.text, q.rule, q.shapes || []);
  return out;
}

/* ---------- what a quiet move does ---------- */

const FILES = 'abcdefgh';
const pieceList = (chess) => chess.board().flat().filter(Boolean);
// How many squares a piece can go to if it were its side's move (a rough measure of how active it is).
function reach(fen, square, color) {
  try { return new Chess(withTurn(fen, color)).moves({ square, verbose: true }).length; } catch { return null; }
}

// Plain reasons for a move that wins nothing and threatens nothing, most telling first.
export function quietReasons(f) {
  const out = [];
  let before; let after;
  try { before = new Chess(f.fenBefore); after = new Chess(f.fenAfter); } catch { return out; }
  const me = f.me; const them = opp(me);
  const piece = f.promotion || f.piece;
  const file = f.to[0]; const rank = Number(f.to[1]);
  const all = pieceList(after);
  const pawnsOn = (fl, color) => all.filter((p) => p.type === 'p' && p.square[0] === fl && (!color || p.color === color));
  const push = (text, rule, shapes) => out.push({ text, rule, shapes });

  // a passed pawn moving up
  if (piece === 'p' && !f.capture) {
    const ahead = (p) => (me === 'w' ? Number(p.square[1]) > rank : Number(p.square[1]) < rank);
    const near = [file, FILES[FILES.indexOf(file) - 1], FILES[FILES.indexOf(file) + 1]].filter(Boolean);
    const blockers = all.filter((p) => p.type === 'p' && p.color === them && near.includes(p.square[0]) && ahead(p));
    const far = me === 'w' ? rank >= 5 : rank <= 4;
    if (!blockers.length && far) push(T('This pawn is passed: no pawn of theirs can stop it any more, so every step forward ties their pieces down.'), T('Passed pawns must be pushed.'));
  }
  // a rook on a file with no pawn of its own in the way
  if (piece === 'r' && f.from[0] !== file) {
    const mine = pawnsOn(file, me).length; const any = pawnsOn(file).length;
    if (!any) push(T`The rook takes the open ${file}-file: no pawn blocks it there, so it looks all the way into their position.`, T('Rooks belong on open files.'));
    else if (!mine) push(T`The rook goes to the ${file}-file, where none of your own pawns is in its way.`, T('Rooks belong on open files.'));
  }
  // one more defender for something of yours that they attack, or pawn support for a centre pawn
  for (const p of all) {
    if (p.color !== me || p.square === f.to || p.type === 'k') continue;
    const guardsNow = after.attackers(p.square, me).includes(f.to);
    const guardedBefore = before.attackers(p.square, me).includes(f.from);
    if (!guardsNow || guardedBefore) continue;
    const hit = after.attackers(p.square, them);
    if (hit.length) {
      const by = after.get(hit[0]);
      push(T`It adds a defender to your ${NAME[p.type]} on ${p.square}, which their ${NAME[by.type]} on ${hit[0]} attacks.`, T('Count attackers and defenders on every square that is under fire.'), [{ orig: f.to, dest: p.square, brush: 'green' }]);
      break;
    }
    if (piece === 'p' && p.type === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(p.square)) {
      push(T`It backs up your pawn on ${p.square} with another pawn, so that pawn can hold its place in the centre.`, T('A pawn in the centre is strongest when another pawn stands behind it.'), [{ orig: f.to, dest: p.square, brush: 'green' }]);
      break;
    }
  }
  // a pawn move that lets a bishop out
  if (piece === 'p') {
    for (const p of pieceList(before)) {
      if (p.color !== me || p.type !== 'b') continue;
      const was = reach(f.fenBefore, p.square, me); const now = reach(f.fenAfter, p.square, me);
      if (was === 0 && now >= 2) { push(T`It opens a diagonal for your bishop on ${p.square}, which could not move before.`, T('Open lines for your bishops before you close the centre.')); break; }
    }
  }
  // an escape square for a castled king
  const king = all.find((p) => p.type === 'k' && p.color === me);
  if (piece === 'p' && king && ['g', 'h'].includes(king.square[0]) && Number(king.square[1]) === (me === 'w' ? 1 : 8) && ['g', 'h'].includes(file) && rank === (me === 'w' ? 3 : 6)
    && all.some((p) => p.color === them && (p.type === 'r' || p.type === 'q'))) {
    const home = me === 'w' ? '2' : '7';
    const shieldBefore = ['f', 'g', 'h'].every((fl) => { const q = before.get(fl + home); return q && q.type === 'p' && q.color === me; });
    if (shieldBefore) push(T('It gives your king a square to step to, so a check along the back rank can never be checkmate.'), T('Give your castled king an escape square before the rooks and queens come down the board.'));
  }
  // rooks that now see each other
  const linked = (chess) => {
    const rooks = pieceList(chess).filter((p) => p.type === 'r' && p.color === me);
    if (rooks.length !== 2 || rooks[0].square[1] !== rooks[1].square[1]) return false;
    const [a, b] = rooks.map((r) => FILES.indexOf(r.square[0])).sort((x, y) => x - y);
    for (let i = a + 1; i < b; i++) if (chess.get(FILES[i] + rooks[0].square[1])) return false;
    return true;
  };
  if (!linked(before) && linked(after)) push(T('Your rooks now protect each other: nothing stands between them on the back rank.'), T('Finish development by connecting the rooks.'));
  // the king walks towards the centre once the queens are gone
  if (piece === 'k' && !f.castle && !all.some((p) => p.type === 'q')) {
    const dist = (sq) => Math.abs(FILES.indexOf(sq[0]) - 3.5) + Math.abs(Number(sq[1]) - 4.5);
    if (dist(f.to) < dist(f.from)) push(T('With the queens off the board the king is a fighting piece: it steps towards the centre.'), T('In the endgame, bring your king to the centre.'));
  }
  // a piece that simply reaches more squares from here
  if (['n', 'b', 'r', 'q'].includes(piece) && !out.length) {
    const was = reach(f.fenBefore, f.from, me); const now = reach(f.fenAfter, f.to, me);
    if (was !== null && now !== null && now >= was + 3) push(T`From ${f.to} your ${NAME[piece]} reaches ${now} squares; from ${f.from} it reached ${was}.`, T('When nothing is attacked and nothing can be won, improve your worst-placed piece.'));
  }
  return out.slice(0, 2);
}

export function explainGood(f, extra = {}) {
  const r = reasons(f, extra);
  const lines = r.slice(0, 2).map((x) => x.text);
  const small = ['trade', 'develop', 'position', 'centre', 'check', 'saved']; const solid = r.some((x) => !small.includes(x.kind));
  if (extra.wins > 0 && !extra.mateIn && !solid) lines.unshift(T`The gain comes a few moves later: you win ${pts(extra.wins)}.`);
  else if (extra.only && !extra.mateIn && !solid) lines.unshift(T('This is the move that decides the game: every other move gives away much of what you have.'));
  if (!lines.length) {
    lines.push(f.myHangAfter.length
      ? T('There is no clean tactic here. The engine prefers this, but watch your loose pieces.')
      : T('There is no tactic here. It is a quiet move that keeps every piece safe and improves your position a little.'));
  }
  return {
    lines,
    rule: (extra.wins > 0 || extra.only) && !solid ? '' : r[0] ? r[0].rule : T('When nothing is attacked and nothing can be won, improve your worst-placed piece.'),
    shapes: [arrow(f.from, f.to, 'green'), ...r.slice(0, 2).flatMap((x) => x.shapes)],
    kind: r[0] ? r[0].kind : 'quiet',
  };
}

// Why a move of the opening is good, when no line of ours says it: the tactic or the threat first, then the job it does
// for the opening, with the squares it looks at.
const HEART = ['d4', 'e4', 'd5', 'e5'];
export function openingWhy(f, extra = {}) {
  const r = reasons(f, extra).filter((x) => x.kind !== 'develop'); const lines = r.slice(0, 2).map((x) => x.text);
  const c = new Chess(f.fenAfter); const me = f.me; const soft = me === 'w' ? 'f7' : 'f2'; const rank = Number(f.to[1]);
  const looks = [...HEART, soft].filter((s) => s !== f.to && c.attackers(s, me).includes(f.to));
  if (lines.length < 2 && f.develops) lines.push(looks.length ? T`A new piece comes out, and it looks at ${list(looks)}.` : new RegExp(f.me === 'w' ? '[KQ]' : '[kq]').test(f.fenAfter.split(' ')[2]) ? T('A new piece comes out, and you are a step closer to castling.') : T('A new piece comes out.'));
  else if (!lines.length && ['n', 'b', 'q'].includes(f.piece) && looks.length) lines.push(T`From here it looks at ${list(looks)}.`);
  if (!lines.length && f.piece === 'p' && ['a', 'h'].includes(f.to[0]) && rank === (me === 'w' ? 3 : 6)) lines.push(T`It keeps their pieces off ${(f.to[0] === 'a' ? 'b' : 'g') + (me === 'w' ? '4' : '5')}.`);
  if (!lines.length && f.piece === 'p' && looks.length) lines.push(T`The pawn controls ${list(looks)} and gives your pieces room.`);
  if (!lines.length) lines.push(T('It keeps everything guarded and gets you closer to a finished set-up.'));
  return lines;
}

// Follows a line of moves and says what it does to the material for `me`, once nothing more is being taken.
function follow(fen, ucis, me) {
  const c = new Chess(fen); const count = () => c.board().flat().reduce((a, p) => a + (p ? (p.color === me ? 1 : -1) * (VAL[p.type] || 0) : 0), 0);
  const start = count(); const sans = []; let last = 0;
  for (const u of ucis) {
    let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
    sans.push(m.san); if (m.captured || m.promotion) last = sans.length;
  }
  // Only a line that ends quietly says something about material: a last capture counts when it cannot be answered.
  if (!last) return { net: 0, sans: [] };
  if (last === sans.length && !c.isGameOver() && see(c, ucis[last - 1].slice(2, 4)) > 0) return { net: 0, sans: [] };
  return { net: count() - start, sans: sans.slice(0, last) };
}

// Has the piece on this square, attacked and with its owner to move, a square to go to (or a way to be kept)?
function isTrapped(fen, sq) {
  const c = new Chess(fen);
  const p = c.get(sq);
  if (!p || p.type === 'p' || p.type === 'k' || c.isCheck()) return false;
  for (const m of c.moves({ square: sq, verbose: true })) {
    c.move(m); const lost = see(c, m.to); c.undo();
    if (lost - (m.captured ? VAL[m.captured] : 0) <= 0) return false;
  }
  // Another move that saves it (a guard, a block, a counter-check that wins the attacker) also counts as a way out.
  for (const m of c.moves({ verbose: true })) {
    if (m.from === sq) continue;
    c.move(m); const lost = c.isCheck() ? 0 : see(c, sq); c.undo();
    if (lost <= 0) return false;
  }
  return true;
}

// Three pictures that need the line to be seen: a guard that is lured away from what it holds, a pawn that gets through,
// a king that is pulled out by checks. line: the moves from the learner's move on. Nothing is said that the line does not show.
function pattern(f, line) {
  const c = new Chess(f.fenBefore); const ms = []; const fens = [];
  for (const u of line.slice(0, 7)) { fens.push(c.fen()); try { ms.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); } catch { break; } }
  const [, a, b, d] = ms;
  if (a && b && d && b.captured && b.to === a.to && b.piece !== 'k' && d.captured && d.captured !== 'p' && d.to !== b.to) {
    const guard = new Chess(fens[2]);
    if (guard.attackers(d.to, f.me).includes(b.from) && !new Chess(fens[3]).attackers(d.to, f.me).includes(b.to)) {
      return { tag: 'allowed_tactic', lines: [T`Your ${NAME[b.piece]} on ${b.from} was guarding ${yours({ type: d.captured, square: d.to })}. They lure it away with ${a.san}, and then ${d.san} takes what it guarded.`], shapes: [arrow(a.from, a.to, 'red'), arrow(d.from, d.to, 'red')] };
    }
  }
  const run = ms.findIndex((m, i) => i % 2 === 1 && m.promotion);
  if (run > 0) {
    const steps = ms.filter((m, i) => i % 2 === 1 && i <= run).length;
    return { tag: 'allowed_tactic', lines: [steps === 1 ? T`Their pawn becomes a queen at once with ${ms[run].san}.` : T`Their pawn gets through: ${ms[run].san} makes a new queen ${steps} moves from here.`, T('A pawn close to the end is a threat like any other. Stop it first.')], shapes: [arrow(ms[run].from, ms[run].to, 'red')] };
  }
  const checks = ms.filter((m, i) => i % 2 === 1 && /\+/.test(m.san)).length;
  if (checks >= 2 && ms[1] && /\+/.test(ms[1].san)) {
    return { tag: 'allowed_tactic', lines: [T`Your king gets no rest: ${ms[1].san} starts a row of checks (${ms.filter((m, i) => i % 2 === 1 && /\+/.test(m.san)).map((m) => m.san).join(', ')}), and every one of them costs you a move.`], shapes: [arrow(ms[1].from, ms[1].to, 'red')] };
  }
  return null;
}

// The reason for a slip that loses nothing at once and has no name: what the line costs, what their answer attacks,
// what the better line wins, or the habit it goes against. Each is checked on the board before it is said.
function plainReason(f, reply, best, ctx) {
  const shapes = [];
  const cost = ctx.line && ctx.line.length > 2 ? follow(f.fenBefore, ctx.line, f.me) : { net: 0, sans: [] };
  const gain = best && ctx.bestLine && ctx.bestLine.length > 2 ? follow(f.fenBefore, ctx.bestLine, f.me) : { net: 0, sans: [] };
  const caught = reply && reply.newThreats && reply.newThreats.find((h) => h.type !== 'p' && isTrapped(f.fenAfter === reply.fenBefore ? reply.fenAfter : f.fenAfter, h.square));
  if (caught) {
    shapes.push(arrow(reply.from, reply.to, 'red'), circle(caught.square, 'red'));
    return { tag: 'allowed_tactic', lines: [T`After ${reply.san} ${yours(caught)} is trapped: it is attacked and every square it can go to loses it too.`, ...((f.me === 'w' ? Number(caught.square[1]) : 9 - Number(caught.square[1])) >= 4 ? [T('Before you send a piece forward, count the safe squares it can come back to.')] : [])], shapes };
  }
  const seen = ctx.line && ctx.line.length > 2 ? pattern(f, ctx.line) : null;
  if (seen && cost.net <= -1) return { ...seen, lines: [seen.lines[0], T`In the end it costs you ${pts(-cost.net)}.`], shapes: [...shapes, ...seen.shapes] };
  if (reply && cost.net <= -1) {
    shapes.push(arrow(reply.from, reply.to, 'red'));
    return { tag: 'allowed_tactic', lines: [T`It loses ${pts(-cost.net)} a few moves later: ${cost.sans.join(' ')}.`], shapes };
  }
  if (reply && reply.myMatesNext && reply.myMatesNext.length) {
    shapes.push(arrow(reply.from, reply.to, 'red'), arrow(reply.myMatesNext[0].from, reply.myMatesNext[0].to, 'red'));
    return { tag: 'allowed_tactic', lines: [T`Their answer ${reply.san} threatens checkmate with ${reply.myMatesNext[0].san}, so you have to defend.`], shapes };
  }
  if (seen) return { ...seen, shapes: [...shapes, ...seen.shapes] };
  if (gain.net >= 2) return { tag: 'missed_tactic', lines: [T`You had ${best.san}. It wins ${pts(gain.net)}: ${gain.sans.join(' ')}.`], shapes };
  const hit = reply && reply.newThreats && reply.newThreats[0];
  if (hit) {
    shapes.push(arrow(reply.from, reply.to, 'red'));
    return { lines: [T`Their answer ${reply.san} attacks ${yours(hit)}, and you lose time saving it.`], shapes };
  }
  if (gain.net === 1) return { lines: [T`${best.san} was worth a pawn: ${gain.sans.join(' ')}.`], shapes };
  if (best && f.moveNumber <= 15 && best.castle && !f.castle) return { lines: [T('Your king is still in the middle, and you could castle.')], shapes };
  if (best && f.moveNumber <= 12 && best.develops && !f.develops) return { lines: [T`Your ${NAME[f.piece]} moved while other pieces are still at home. ${best.san} brings one out.`], shapes };
  if (f.moveNumber <= 10 && f.piece === 'q') return { lines: [T('The queen came out early, and they can gain time by attacking it.')], shapes };
  if (reply && reply.piece === 'k' && f.piece !== 'k' && pieceList(new Chess(f.fenAfter)).filter((p) => p.type !== 'p' && p.type !== 'k').length <= 2) return { lines: [T`In an ending the king is a strong piece. After ${reply.san} their king is better placed than yours.`], shapes: [arrow(reply.from, reply.to, 'red')] };
  if (reply && reply.check) return { lines: [T`It gives them ${reply.san} with check, so they choose what happens next.`], shapes };
  return { lines: [reply ? T`No single piece is lost here: after ${reply.san} their position is simply better.` : T('No single piece is lost here, but their position is simply better now.')], shapes };
}

/* ---------- what went wrong with a move (the mover is "you") ---------- */

// ctx: { reply: uci of their best answer, replyMate: mate-in-N for them or null, bestFacts, bestExtra }
// A stored verdict is a finished sentence in the language of its day. In another language the part that can be
// worked out from the position is said again: the better move, its reason and the rule.
export function retell(note, fen) {
  const f = note.best ? moveFacts(fen, note.best) : null; const why = f ? reasons(f)[0] : null;
  return { ...note, lines: f ? [T`Better was ${f.san}.${why ? ` ${why.text}` : ''}`] : [], rule: RULES[note.tag] || '' };
}

export function diagnose(f, ctx = {}) {
  const out = { tag: 'other', lines: [], rule: '', shapes: [arrow(f.from, f.to, 'red')], better: null };
  const reply = ctx.reply ? moveFacts(f.fenAfter, ctx.reply) : null;
  const moved = NAME[f.promotion || f.piece];
  let found = false;

  if (ctx.replyMate && reply) {
    out.tag = 'allowed_mate';
    out.lines.push(ctx.replyMate === 1 ? T`This allows checkmate: ${reply.san}.` : T`This allows a forced checkmate in ${ctx.replyMate} moves, starting with ${reply.san}.`);
    out.shapes.push(arrow(reply.from, reply.to, 'red'));
    found = true;
  } else if (reply && reply.capture) {
    const victimSq = reply.to;
    const attacker = theirs({ type: reply.piece, square: reply.from });
    const hang = f.myHangAfter.find((h) => h.square === victimSq);
    if (f.capture && victimSq === f.to && f.capture.net < 0) {
      out.tag = 'bad_trade';
      out.lines.push(T`You took a ${NAME[f.capture.type]} (${VAL[f.capture.type]}) with your ${moved} (${VAL[f.piece]}), but it was defended.`);
      out.lines.push(T`After ${reply.san} you have lost ${pts(-f.capture.net)} of material.`);
      found = true;
    } else if (hang && !(f.capture && victimSq === f.to && f.capture.net >= 0)) {
      const fresh = f.newHanging.find((h) => h.square === victimSq);
      const victim = yours(hang);
      if (!fresh) {
        out.tag = 'ignored_threat';
        out.lines.push(T`${cap(victim)} was already under attack from ${attacker}, and this move did not deal with it.`);
      } else if (fresh.why === 'moved-into-attack') {
        out.tag = 'hung_piece';
        out.lines.push(T`You put your ${moved} on ${f.to}, where ${attacker} can take it.`);
        out.lines.push(hang.defenders.length === 0 ? T('Nothing defends it there.')
          : hang.attackers.length > hang.defenders.length ? T`It is attacked ${W.times(hang.attackers.length)} and defended only ${W.times(hang.defenders.length)}.`
            : VAL[reply.piece] < VAL[hang.type] ? T('It is defended, but they capture with a cheaper piece, so you still lose material.')
              : !new Chess(reply.fenAfter).moves({ verbose: true }).some((m) => m.to === victimSq) ? T('It looks defended, but the guard cannot take back: it is pinned or your king is in check.')
                : T('It is defended, but not often enough: count every piece that can take there, also the ones standing behind another.'));
      } else if (fresh.why === 'removed-defender') {
        out.tag = 'moved_defender';
        out.lines.push(T`Your ${moved} was guarding ${victim}. Once it moved, ${attacker} can take that piece.`);
      } else if (fresh.why === 'opened-line') {
        out.tag = 'hung_piece';
        out.lines.push(T`Moving your ${moved} opened a line for ${attacker} to attack ${victim}.`);
      } else {
        out.tag = 'hung_piece';
        out.lines.push(T`After this move, ${attacker} can take ${victim}.`);
      }
      out.lines.push(T`That costs you ${pts(hang.gain)} of material.`);
      found = true;
    }
    if (found) out.shapes.push(arrow(reply.from, reply.to, 'red'));
  }

  if (!found && reply) {
    const piece = theirs({ type: reply.promotion || reply.piece, square: reply.to });
    if (reply.fork) {
      const names = reply.fork.targets.map((t) => (t.type === 'k' ? W.yourKing : yours(t)));
      out.tag = 'allowed_fork';
      out.lines.push(T`This allows ${reply.san}, a fork: ${piece} attacks ${list(names)} at once, and you can only save one.`);
      out.shapes.push(arrow(reply.from, reply.to, 'red'), ...reply.fork.targets.map((t) => arrow(reply.to, t.square, 'red')));
      found = true;
    } else if (reply.skewer || reply.pin || reply.discovered) {
      out.tag = 'allowed_tactic';
      const what = reply.skewer ? T`a skewer: ${reply.skewer.front.type === 'k' ? W.yourKing : yours(reply.skewer.front)} must move and ${yours(reply.skewer.back)} falls`
        : reply.pin ? T`a pin on ${yours(reply.pin.pinned)}`
          : T`a discovered attack on ${reply.discovered.target.type === 'k' ? W.yourKing : yours(reply.discovered.target)}`;
      out.lines.push(T`This allows ${reply.san}, ${what}.`);
      out.shapes.push(arrow(reply.from, reply.to, 'red'));
      found = true;
    }
  }

  const best = ctx.bestFacts && ctx.bestFacts.san !== f.san ? ctx.bestFacts : null;
  const bestReasons = best ? reasons(best, ctx.bestExtra) : [];
  const strong = bestReasons.find((r) => ['mate', 'capture', 'fork', 'skewer', 'pin', 'discovered', 'defence'].includes(r.kind));
  // What he passed up comes first when it was worth more than what the move lost: a checkmate, or a bigger free piece.
  const lost = Math.max(0, ...f.newHanging.map((h) => h.gain), f.capture && f.capture.net < 0 ? -f.capture.net : 0);
  // Only in the review after the game: during it, that would give the better move away.
  const bigger = ctx.review && found && best && strong && !ctx.replyMate && (strong.kind === 'mate' || (strong.kind === 'capture' && best.capture && best.capture.net >= Math.max(3, lost + 1)));
  if (bigger) {
    out.tag = strong.kind === 'mate' ? 'missed_mate' : 'missed_capture';
    out.lines.unshift(T`You had ${best.san}. ${strong.text}`);
    out.shapes.push(arrow(best.from, best.to, 'green'), ...strong.shapes);
  } else if (!found) {
    if (best && strong) {
      out.tag = strong.kind === 'mate' ? 'missed_mate' : strong.kind === 'capture' ? 'missed_capture' : strong.kind === 'defence' ? 'allowed_mate' : 'missed_tactic';
      out.lines.push(T`You had ${best.san}. ${strong.text}`);
      out.shapes.push(arrow(best.from, best.to, 'green'), ...strong.shapes);
    } else {
      const why = plainReason(f, reply, best, ctx);
      out.tag = why.tag || out.tag;
      out.lines.push(...why.lines);
      out.shapes.push(...why.shapes);
      if (best) {
        out.better = T`Better was ${best.san}.${bestReasons[0] ? ` ${bestReasons[0].text}` : ''}`;
        out.shapes.push(arrow(best.from, best.to, 'green'));
      }
    }
  } else if (best) {
    out.better = T`Better was ${best.san}.${bestReasons[0] ? ` ${bestReasons[0].text}` : ''}`;
    out.shapes.push(arrow(best.from, best.to, 'green'));
  }
  out.rule = RULES[out.tag];
  // The answer that punishes the move, when one was identified: where it starts and where it lands.
  out.reply = found && reply ? { from: reply.from, to: reply.to, san: reply.san } : null;
  return out;
}

/* ---------- judging a move before it is played (the lessons on safety and trades) ---------- */

// Why a move that looks risky is fine: who can take, and what taking would cost them.
export function safeWhy(f) {
  const c = new Chess(f.fenAfter);
  const hits = c.attackers(f.to, f.them); const guards = c.attackers(f.to, f.me);
  const moved = NAME[f.promotion || f.piece];
  if (f.capture && f.capture.net > 0) return [f.myHangAfter.length ? T`Yes, take it. You win ${pts(f.capture.net)}, more than they can take back.` : T`Yes, take it. You win ${pts(f.capture.net)}, and nothing of yours is left to be taken for free.`];
  if (hits.length && guards.length) return [T`Yes. ${cap(theirs({ type: c.get(hits[0]).type, square: hits[0] }))} can take your ${moved}, but ${yours({ type: c.get(guards[0]).type, square: guards[0] })} guards the square, so they gain nothing.`, T('Attacked is not the same as lost. Count who takes and who takes back.')];
  return [T`Yes. No piece of theirs can take your ${moved} on ${f.to}, and it was not needed where it stood.`, T('Two questions, every move: is the square safe, and was the piece guarding something?')];
}

// Everything that is taken on one square after this capture, each side with its cheapest piece, while it pays.
export function takesOn(f) {
  const c = new Chess(f.fenAfter); const out = [];
  for (let k = 0; k < 8; k++) {
    if (see(c, f.to) <= 0) break; // taking back would cost more than it brings
    const ms = c.moves({ verbose: true }).filter((m) => m.to === f.to && m.captured).sort((a, b) => (VAL[a.piece] || 99) - (VAL[b.piece] || 99));
    if (!ms.length) break;
    out.push(ms[0].from + ms[0].to + (ms[0].promotion ? 'q' : ''));
    c.move(ms[0]);
  }
  return out;
}
export function tradeWhy(f) {
  const n = f.capture.net; const c = new Chess(f.fenBefore); const sans = [];
  for (const u of [f.uci, ...takesOn(f)]) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
  const before = new Chess(f.fenBefore);
  if (sans.length === 1 && n > 0 && new Chess(f.fenAfter).attackers(f.to, f.them).length) return [T`${sans[0]}. They can take back, but that would cost them even more, so you stay ${pts(n)} up.`];
  return [T`${sans.join(' ')}. When the taking stops you are ${n > 0 ? T`${pts(n)} up` : n < 0 ? T`${pts(-n)} down` : T('level')}.`,
    T`You have ${before.attackers(f.to, f.me).length} pieces aimed at ${f.to}, they have ${before.attackers(f.to, f.them).length} guarding it. But count what each piece costs, not only how many there are.`];
}

/* ---------- a puzzle try that is not the engine's first choice ---------- */

// How their king gets out of a check that is not mate.
function wayOut(f) {
  const c = new Chess(f.fenAfter);
  const replies = c.moves({ verbose: true });
  const takes = replies.find((m) => m.captured && f.checkers.some((k) => k.square === m.to));
  if (takes) return T`they take your ${NAME[takes.captured]} on ${takes.to} with their ${NAME[takes.piece]}`;
  const steps = replies.find((m) => m.piece === 'k');
  if (steps) return T`their king ${steps.captured ? T`takes on ${steps.to}` : T`steps to ${steps.to}`}`;
  return replies[0] ? T`they block with their ${NAME[replies[0].piece]} on ${replies[0].to}` : T('they have an answer');
}

// Does the move still do the job the puzzle sets? ctx: { drop: Win% lost against the best move,
// bestNet / mineNet: material each line comes to once the taking is done, mineMate: forced mate for the
// mover after this move (in how many of his moves, 0 when none), lostMate: forced mate against him,
// bestMate, best: facts of the best move }.
// ok: lines say what the move did and what was stronger still (close: as good as the best, nothing to add).
// Not ok: lines say exactly what the move leaves undone (sharp: about the puzzle's own job).
export function judgeTry(theme, f, ctx) {
  const { drop, bestNet, mineNet, mineMate, lostMate, bestMate, best } = ctx;
  const same = { ok: true, close: true, lines: [] };
  const yes = (...lines) => ({ ok: true, close: false, lines: lines.filter(Boolean) });
  const no = (sharp, ...lines) => ({ ok: false, sharp, lines: lines.filter(Boolean) });
  if (f.mate) return same;
  if (theme === 'mate1') {
    return no(true, f.check ? T`That is check, but not checkmate: ${wayOut(f)}.` : T('That is not a check. Checkmate is a check the king cannot get out of: go through every check you have.'));
  }
  if (theme === 'mate2') {
    if (mineMate && mineMate <= 2) return same;
    if (lostMate) return no(false);
    const look = best && best.check ? T('Go through every check you have.') : T('The first move does not have to be a check.');
    if (mineMate) return no(true, T`That wins too, but it takes ${mineMate} moves to mate. There is a checkmate in two here.`, look);
    return no(true, mineNet > 0 || drop < 5 ? T('That wins material, but this position holds a forced checkmate in two moves.') : T('This position holds a forced checkmate in two moves, and this is not its first move.'), look);
  }
  if (theme === 'missed_mate' && bestMate && !mineMate) return no(true, T('That may win too, but this position holds a forced checkmate.'), T('Go through every check you have.'));
  if (drop < 5) return same;
  if (lostMate) return no(false);
  // The stronger move is named only when the reason can be given with it.
  const left = f.myHangAfter[0];
  const better = bestMate ? T`it is checkmate in ${bestMate === 1 ? T('one move') : T`${bestMate} moves`}`
    : bestNet > Math.max(mineNet, 0) ? T`it wins ${pts(bestNet)}`
      : bestNet > mineNet ? T('it loses nothing')
        : left ? T`it does not leave ${yours(left)} to be taken` : '';
  const stronger = !best || best.san === f.san || !better ? '' : T`Stronger still was ${best.san}: ${better}.`;
  const reply = ctx.reply ? moveFacts(f.fenAfter, ctx.reply) : null;
  const later = T`it loses material a few moves on${reply ? T`, starting with ${reply.san}` : ''}`;

  if (theme === 'save' || theme === 'defend') {
    // Saving a piece: nothing of his is left to take (a piece traded off for its equal counts as saved) and he
    // comes out no worse than the best move does. Stopping a mate: the mate is gone, at a cost of a pawn at most.
    const traded = Boolean(f.capture && f.capture.net >= 0 && f.myHangAfter.length && f.myHangAfter.every((h) => h.square === f.to));
    const keeps = mineNet >= Math.min(0, bestNet) - (theme === 'defend' ? 1 : 0);
    if (!f.theirMatesNow.length && keeps && (theme === 'defend' || traded || !f.myHangAfter.length)) {
      if (theme === 'save') return yes(traded ? T('That does the job: you traded it off, and nothing is lost.') : T('That does the job: nothing of yours can be taken for free now.'), stronger);
      return yes(mineNet > 0 ? T`That does the job: the checkmate is stopped and you come out ${pts(mineNet)} ahead.`
        : mineNet < 0 ? T`That does the job: the checkmate is stopped. It costs you ${pts(-mineNet)}.`
          : left ? T('That does the job: the checkmate is stopped.') : T('That does the job: the checkmate is stopped and it costs you nothing.'), stronger);
    }
    if (f.theirMatesNow.length) return no(true, theme === 'save' ? T`This allows checkmate: ${f.theirMatesNow[0].san}.` : T`They still have checkmate: ${f.theirMatesNow[0].san}.`);
    const still = f.stillHanging[0]; const fresh = f.newHanging[0];
    if (theme === 'defend') {
      const h = f.myHangAfter[0];
      return no(true, h ? T`That stops the checkmate, but ${theirs(h.taker)} can take ${yours(h)}.` : T`That stops the checkmate, but ${later}.`, T('One move stops it and loses nothing.'));
    }
    if (still) return no(true, T`${cap(yours(still))} is still under attack from ${theirs(still.taker)}, and this move did not deal with it.`);
    if (fresh) {
      return no(true, fresh.why === 'moved-into-attack' ? T`You put your ${NAME[f.promotion || f.piece]} on ${f.to}, where ${theirs(fresh.taker)} can take it.`
        : fresh.why === 'removed-defender' ? T`Your ${NAME[f.piece]} was guarding ${yours(fresh)}. Once it moved, ${theirs(fresh.taker)} can take that piece.`
          : T`After this move, ${theirs(fresh.taker)} can take ${yours(fresh)}.`);
    }
    return no(true, T`It looks safe, but ${later}.`);
  }

  if (theme === 'free' || theme === 'count') {
    if (f.capture && mineNet >= Math.max(1, bestNet - 1) && drop < 30) return yes(T`That wins ${pts(mineNet)}.`, stronger);
    if (!f.capture) return no(true, T('Nothing was taken.'), theme === 'free' ? T('Something of theirs can be taken for nothing: go through every capture you have.') : T('One capture wins material here: count the attackers and the defenders on each one.'));
    if (mineNet >= 1 && bestNet > mineNet) return no(true, T`That wins ${pts(mineNet)}, but there is ${pts(bestNet)} to win here. Look for the bigger prize.`);
    return no(false, mineNet < 0 ? T`That capture costs you ${pts(-mineNet)} once the taking is done.` : T('That capture wins nothing once they take back.'));
  }

  if (theme === 'fork' || theme === 'pin' || theme === 'discovered') {
    if (mineNet >= Math.max(1, bestNet - 1) && drop < 30) return yes(T`That wins ${pts(mineNet)} as well, by another road.`, stronger);
    if (mineNet >= 1 && bestNet > mineNet) return no(true, T`That wins ${pts(mineNet)}, but there is ${pts(bestNet)} to win here.`);
  }

  if (mineNet < 0) return no(false, reply ? T`This loses material: after ${reply.san} you end up ${pts(-mineNet)} down.` : T`This loses material: you end up ${pts(-mineNet)} down.`);
  if (bestMate) return no(false, T('There is a forced checkmate here, and this is not it.'));
  if (bestNet > mineNet) return no(false, mineNet > 0 ? T`That wins ${pts(mineNet)}, but there is ${pts(bestNet)} to win here.` : T`Nothing is lost, but there is ${pts(bestNet)} to win here and this does not win it.`);
  return no(false, T('It does no harm, but it is not the move this position is about.'));
}

/* ---------- what did their last move change? (o = facts of the opponent's move) ---------- */

export function whatChanged(o) {
  const threats = []; const chances = []; const shapes = [arrow(o.from, o.to, 'paleBlue')];
  if (o.capture) {
    const back = o.myHangAfter.some((h) => h.square === o.to);
    threats.push(T`They took your ${NAME[o.capture.type]} on ${o.to}.${back ? T(' You can take back.') : ''}`);
  }
  if (o.check) threats.push(T`You are in check from ${list(o.checkers.map(theirs))}. You must deal with it now.`);
  if (o.myMatesNext.length && !o.check) {
    threats.push(T`They threaten checkmate with ${o.myMatesNext[0].san}.`);
    shapes.push(arrow(o.myMatesNext[0].from, o.myMatesNext[0].to, 'red'));
  }
  for (const t of o.theirHangAfter) {
    const fresh = o.newThreats.some((n) => n.square === t.square);
    const support = t.defenders.length === 0 ? T('Nothing defends it.') : T`It is attacked ${W.times(t.attackers.length)} and defended ${W.times(t.defenders.length)}.`;
    threats.push(T`${fresh ? T('New: ') : T('Still there: ')}${theirs(t.taker)} can take ${yours(t)}. ${support}`);
    shapes.push(arrow(t.taker.square, t.square, 'red'));
  }
  for (const h of o.myHangAfter) {
    if (o.capture && h.square === o.to) continue;
    chances.push(T`${cap(theirs(h))} can be won: taking it gains you ${pts(h.gain)}.`);
    shapes.push(circle(h.square, 'green'));
  }
  const quiet = o.castle ? T('They castled.') : o.develops ? T('They developed a piece.') : T('It is a quiet move.');
  return {
    question: T('Their last move changed something. What does it attack, and did it leave anything undefended?'),
    lines: threats.length || chances.length ? [...threats, ...chances] : [T`No direct threat. ${quiet}`],
    hasThreat: threats.length > 0,
    hasChance: chances.length > 0,
    shapes,
    rule: RULES.ignored_threat,
  };
}

/* ---------- the hint ladder: attention, category, piece, then the move ---------- */

const CATEGORY = {
  mate: T('There is a checkmate here. Look at every check.'),
  capture: T('There is a capture that wins material. Count attackers and defenders.'),
  fork: T('One move attacks two things at once.'),
  skewer: T('Two of their pieces are lined up. Look along the ranks, files and diagonals.'),
  pin: T('Two of their pieces are lined up. Look along the ranks, files and diagonals.'),
  discovered: T('Moving one of your pieces uncovers an attack from another.'),
  defence: T('They threaten checkmate. Stop that before anything else.'),
  saved: T('One of your pieces is under attack and needs saving.'),
  threat: T('You can make a threat they have to answer.'),
  trade: T('There is a sensible trade available.'),
  castle: T('Think about your king.'),
  develop: T('No tactics here. Get a new piece into the game.'),
  centre: T('No tactics here. Claim the centre.'),
  promotion: T('A pawn can go all the way.'),
  check: T('Look at your checks.'),
  quiet: T('No tactics here. Find your worst-placed piece and improve it.'),
};

export function hintLadder(best, extra = {}) {
  const why = explainGood(best, extra);
  const mateIn = extra.mateIn || (best.mate ? 1 : 0);
  const kind = why.kind === 'capture' && best.capture && !best.capture.defended ? 'free' : why.kind;
  const threat = best.theirMatesBefore[0] || null;
  const loose = best.myHangBefore[0] || null;
  let first; let second;
  if (mateIn) {
    // Mate: where to look is the checks, and how many there are.
    const checks = new Chess(best.fenBefore).moves({ verbose: true }).filter((m) => /[+#]/.test(m.san));
    const n = checks.length;
    first = { text: `${mateIn === 1 ? T('There is a checkmate in one move.') : T`There is a checkmate in ${mateIn} moves.`} ${n === 1 ? T('You have one check here: go through it.') : T`You have ${n} checks here: go through each one.`}`, shapes: [] };
    second = mateIn === 1
      ? { text: T('A check is mate when the king cannot step away, the checking piece cannot be taken, and nothing can block. Test each check against those three.'), shapes: [] }
      : { text: best.check ? T('The first move is a check. After it they have only one answer, and then comes the mate.') : T('The first move is not a check: it closes the king\'s last way out, and the mate follows whatever they do.'), shapes: [] };
  } else if (threat && (kind === 'defence' || best.parriedMate)) {
    first = { text: T`They threaten checkmate: ${threat.san}. That comes before anything else.`, shapes: [arrow(threat.from, threat.to, 'red')] };
    const xy = (q) => [q.charCodeAt(0) - 97, Number(q[1]) - 1];
    const [ax, ay] = xy(threat.from); const [bx, by] = xy(threat.to); const [mx, my] = xy(best.to);
    const onLine = (ax === bx || ay === by || Math.abs(ax - bx) === Math.abs(ay - by))
      && (mx - ax) * (by - ay) === (my - ay) * (bx - ax) && Math.min(ax, bx) <= mx && mx <= Math.max(ax, bx) && Math.min(ay, by) <= my && my <= Math.max(ay, by)
      && best.to !== threat.from && best.to !== threat.to;
    const here = best.capture && best.capture.square === threat.from ? T('Here: take the piece.')
      : best.piece === 'k' ? T('Here: the king moves out of the net.')
        : onLine ? T('Here: block the line.')
          : best.to === threat.to ? T('Here: put a piece of your own on the square the mate needs.')
            : T('Here: guard the square the mate lands on, or give the king a way out.');
    second = { text: `${T('A mate can be stopped by taking the piece that gives it, blocking its line, guarding the square, or giving the king a way out.')} ${here}`, shapes: [arrow(threat.from, threat.to, 'red')] };
  } else if (loose && best.saved.length && !best.check) {
    const h = best.saved.find((x) => x.square === loose.square) || best.saved[0];
    const how = { moved: T('move it away to a safe square'), captured: T('take the piece that attacks it'), blocked: T('block the line of the attack'), defended: T('defend it so that taking it costs them'), tempo: T('make a bigger threat first'), safe: T('make it safe') }[h.how] || T('make it safe');
    first = { text: T`${cap(yours(h))} is the one in danger: ${theirs(h.taker)} attacks it.`, shapes: [circle(h.square, 'red'), arrow(h.taker.square, h.square, 'red')] };
    second = { text: T`A piece in danger can move away, be defended, have its attacker taken, or have the line blocked. Here: ${how}.`, shapes: [circle(h.square, 'red'), arrow(h.taker.square, h.square, 'red')] };
  } else {
    const marks = best.fork ? best.fork.targets.map((t) => circle(t.square, 'yellow'))
      : best.pin ? [circle(best.pin.pinned.square, 'yellow')]
        : best.skewer ? [circle(best.skewer.front.square, 'yellow'), circle(best.skewer.back.square, 'yellow')]
          : best.discovered ? [circle(best.discovered.target.square, 'yellow')] : [];
    first = { text: best.check ? T('Look at their side first: go through every check you have, then every capture.') : loose ? T('One of your pieces is attacked, but you have something stronger than saving it. Go through every check, then every capture.') : T('Your pieces are safe. Look at their side: every check, then every capture.'), shapes: [] };
    second = { text: `${kind === 'free' ? T('One of their pieces can be taken for free.') : CATEGORY[kind] || CATEGORY.quiet}${!marks.length ? '' : marks.length === 1 ? T(' The target is ringed.') : T(' The targets are ringed.')}`, shapes: marks };
  }
  return [
    first,
    second,
    { text: T`The piece to move is circled: your ${NAME[best.piece]} on ${best.from}. Where does it do the most?`, shapes: [circle(best.from, 'blue')] },
    { text: `${best.san}. ${why.lines.join(' ')}`, rule: why.rule, shapes: why.shapes, reveal: true },
  ];
}

/* ---------- pings ---------- */

export function pingSquare(fen, sq, you) {
  const s = squareFacts(fen, sq);
  if (!s) return { title: sq, lines: [T('I could not read that square.')], shapes: [] };
  const mineOf = (c) => (c === you ? yours : theirs);
  if (s.empty) {
    const mine = you === 'w' ? s.white : s.black; const other = you === 'w' ? s.black : s.white;
    return {
      title: T`${sq} (empty)`,
      lines: [
        mine.length ? T`You cover it with ${list(mine.map((p) => `${NAME[p.type]} ${p.square}`))}.` : T('None of your pieces cover it.'),
        other.length ? T`They cover it with ${list(other.map((p) => `${NAME[p.type]} ${p.square}`))}.` : T('None of their pieces cover it.'),
      ],
      shapes: [circle(sq, 'blue')],
    };
  }
  const own = s.color === you;
  const self = mineOf(s.color)(s);
  const foe = own ? theirs : yours; const friend = own ? yours : theirs;
  const lines = [];
  lines.push(s.attackers.length ? T`Attacked by ${list(s.attackers.map(foe))}.` : T('Nothing attacks it.'));
  lines.push(s.defenders.length ? T`Defended by ${list(s.defenders.map(friend))}.` : T('Nothing defends it.'));
  if (s.type !== 'k') {
    if (s.danger && s.danger.held) lines.push(own ? T`You are in check, and this is in danger too: once the check is dealt with, ${theirs(s.danger.taker)} can take it, and you lose ${pts(s.danger.gain)}.` : T`They are in check, and this is loose as well: ${yours(s.danger.taker)} can take it for ${pts(s.danger.gain)} if it is still there after they answer.`);
    else if (s.danger) lines.push(own ? T`It can be won: ${theirs(s.danger.taker)} takes, and you lose ${pts(s.danger.gain)}.` : T`You can win it: ${yours(s.danger.taker)} takes, and you gain ${pts(s.danger.gain)}.`);
    else lines.push(s.attackers.length ? T('It is safe for now: taking it would not gain material.') : T('It is safe.'));
  }
  if (s.attacks.length) {
    lines.push(T`It attacks ${list(s.attacks.map((a) => `${foe(a)} (${a.wins > 0 ? T`taking wins ${a.wins}` : a.wins === 0 ? T('an even trade') : T`taking loses ${-a.wins}`})`))}.`);
  } else lines.push(T('It attacks nothing right now.'));
  if (s.guards.length) lines.push((s.guards.length === 1 ? T`It is guarding ${list(s.guards.map(friend))}. If it moves away, that piece can be taken.` : T`It is guarding ${list(s.guards.map(friend))}. If it moves away, those pieces can be taken.`));
  const shapes = [circle(sq, 'blue'), ...s.attackers.map((a) => arrow(a.square, sq, 'red')), ...s.guards.map((g) => arrow(sq, g.square, 'yellow'))];
  return { title: cap(self), lines, shapes };
}

export function pingMove(fen, from, to, you) {
  const f = moveFacts(fen, { from, to, promotion: 'q' });
  if (!f) {
    // Not a move for the side to move. If the other side could play it with a free move, say what it would do.
    const flip = passed(fen);
    const g = flip ? moveFacts(flip, { from, to, promotion: 'q' }) : null;
    if (!g) return { legal: false, title: `${from} to ${to}`, lines: [T('That is not a legal move in this position.')], shapes: [] };
    const their = g.me !== you;
    const lines = [their ? T('It is not their move yet. This is what it would do next:') : T('It is not your move yet. This is what it would do next:')];
    if (g.mate) lines.push(T('It would be checkmate.'));
    else if (g.capture && g.capture.net > 0) lines.push(their ? T`It would win your ${NAME[g.capture.type]}${g.capture.defended ? '' : T(', which nothing defends')}.` : T`It would win their ${NAME[g.capture.type]}.`);
    else if (g.capture) lines.push(their ? T`It would take your ${NAME[g.capture.type]}, and you could take back without losing anything.` : T`It would take their ${NAME[g.capture.type]}, and they could take back.`);
    else lines.push(g.check ? T('It would give check.') : T('It would not take anything.'));
    return { legal: false, threat: true, title: their ? T`Their ${g.san}, if it were their move` : T`Your ${g.san}, if it were your move`, lines, shapes: [arrow(from, to, their ? 'red' : 'paleBlue')] };
  }
  if (f.me !== you) return { legal: false, title: f.san, lines: [T('That is their piece. Ping one of their pieces with a single tap to see what it attacks.')], shapes: [] };
  const lines = [];
  if (f.mate) lines.push(T('It is checkmate.'));
  if (f.theirMatesNow.length) lines.push(T`It allows checkmate: ${f.theirMatesNow[0].san}.`);
  for (const h of f.newHanging) lines.push(T`After it, ${theirs(h.taker)} can take ${yours(h)}. You would lose ${pts(h.gain)}.`);
  for (const h of f.stillHanging) lines.push(T`It leaves ${yours(h)} under attack.`);
  if (f.capture && f.capture.net < 0) lines.push(T`The capture loses material: you come out ${pts(-f.capture.net)} down.`);
  const safe = lines.length === 0 || (f.mate && lines.length === 1);
  if (safe && !f.mate) lines.push(T('Nothing of yours can be won by a single capture after this move.'));
  const good = reasons(f);
  if (safe && good.length) lines.push(good[0].text);
  return {
    legal: true, safe, facts: f, title: f.san,
    question: T('Before I answer: after this move, what can they capture, and do they have a check?'),
    lines,
    shapes: [arrow(from, to, safe ? 'green' : 'red'), ...f.newHanging.map((h) => arrow(h.taker.square, h.square, 'red'))],
  };
}
