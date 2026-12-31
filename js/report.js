// A finished game laid out to be read: every move with its mark and the moments that decided it. Over several
// games: what keeps going well and what keeps costing material, each with the moves that show it.
// Built only from what a review saved (the move list and the coach's notes), so it needs no engine.

import { Chess } from './lib.js';
import { t as T, L as W } from './i18n.js';
import * as Coach from './coach.js';

const GLYPH = { inaccuracy: '?!', mistake: '?', blunder: '??', brilliant: '!!', great: '!' };
const CENTRE = new Set(['e4', 'd4', 'Nf3', 'c4']);
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w';
const ORDER = { blunder: 0, mate: 1, mistake: 2, strong: 3, missed: 4 };
const MOST = 8; // key moments shown for one game
// Winning chances lost by a move when the note does not say (small losses are not stored), and the usual
// curve from that loss to a score out of 100. An estimate: it is built from the coach's marks.
const LOSS = { best: 0, good: 2, inaccuracy: 7, mistake: 12, blunder: 22 };
const scoreOf = (d) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669));
export function accuracyOf(losses) {
  const xs = losses.filter((d) => d != null);
  return xs.length ? Math.round(xs.reduce((a, d) => a + scoreOf(d), 0) / xs.length) : null;
}

const kindLabel = (kind, mark) => (kind === 'blunder' ? T('Blunder') : kind === 'mistake' ? T('Mistake') : kind === 'mate' ? T('Missed mate in one')
  : kind === 'strong' ? (mark === 'brilliant' ? T('Brilliant move') : T('Great move')) : T('Missed chance'));

// The learner's winning chances through the game, from the moments the coach measured them (before and after
// each move that lost something), closed by the result. Too few measurements: no curve.
function curveOf(points, plies, result) {
  if (points.length < 4) return null;
  const out = points[0].x > 0 ? [{ x: 0, y: 50 }, ...points] : [...points];
  const end = result === 'win' ? 100 : result === 'loss' ? 0 : result === 'draw' ? 50 : null;
  if (end != null && out[out.length - 1].x < plies) out.push({ x: plies, y: end });
  return { plies, points: out };
}

// One game. detail: the saved game (moves, notes); summary: its line in the list of games, if there is one.
export function gameReport(detail, summary = {}) {
  const c = new Chess(detail.startFen);
  const notes = detail.notes || {};
  const moves = []; const found = []; const mine = []; const curve = [];
  for (let i = 0; i < detail.moves.length; i++) {
    const fen = c.fen();
    let m;
    try { m = c.move(detail.moves[i]); } catch { break; }
    const ply = i + 1;
    const own = m.color === detail.human;
    const note = own ? notes[ply] || null : null;
    const n = Number(fen.split(' ')[5]) || Math.ceil(ply / 2);
    const no = `${n}${m.color === 'w' ? '.' : '...'}`;
    const mark = note && (note.mark === 'brilliant' || note.mark === 'great') ? note.mark : null;
    const cls = note ? mark || note.cls : null;
    moves.push({ ply, n, no, san: m.san, white: m.color === 'w', mine: own, cls: GLYPH[cls] ? cls : '', glyph: GLYPH[cls] || '' });
    if (!own) continue;
    mine.push({ san: m.san, cls: note ? note.cls : null, d: note ? (note.d != null ? note.d : LOSS[note.cls]) : null });
    if (note && note.w != null) { curve.push({ x: ply - 1, y: note.w }); curve.push({ x: ply, y: Math.max(0, note.w - (note.d || 0)), cls: note.cls === 'blunder' || note.cls === 'mistake' ? note.cls : '' }); }
    if (!note) continue;
    let best = null;
    if (note.best && note.best !== m.san) { try { const b = new Chess(fen).move(note.best); best = { san: b.san, from: b.from, to: b.to }; } catch { best = null; } }
    const mate = Boolean(best && /#$/.test(best.san) && !/#$/.test(m.san));
    const bad = note.cls === 'blunder' || note.cls === 'mistake';
    if (!bad && !mate && !mark && note.mark !== 'missed') continue;
    const kind = bad ? note.cls : mate ? 'mate' : mark ? 'strong' : 'missed';
    const lines = [];
    if (mate) lines.push(T`Mate in one was here: ${best.san}.`);
    if (note.lines) lines.push(...note.lines);
    else if (mark === 'brilliant') lines.push(T('You gave up material and it works.'));
    else if (mark === 'great') lines.push(T('The only good move here. Everything else was clearly worse.'));
    else if (kind === 'missed' && best) lines.push(T`A brilliant move was here: ${best.san}.`);
    const tag = note.tag && note.tag !== 'other' ? note.tag : null;
    found.push({
      ply, n, no, san: m.san, glyph: GLYPH[cls] || '', fen, from: m.from, to: m.to, best, kind, mate, tag,
      label: tag && bad ? `${kindLabel(kind)}: ${String(Coach.TAG_LABEL[tag] || tag).toLowerCase()}` : kindLabel(kind, mark), lines, rule: (tag && Coach.RULES[tag]) || (note.rule ? Coach.RULES.other : ''),
    });
  }
  const moments = found.length <= MOST ? found
    : [...found].sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.ply - b.ply).slice(0, MOST).sort((a, b) => a.ply - b.ply);
  const count = (cls) => mine.filter((x) => x.cls === cls).length;
  const standard = String(detail.startFen).startsWith(START);
  const first8 = mine.slice(0, 8).map((x) => x.san);
  const matesFound = mine.filter((x) => /#$/.test(x.san)).length;
  const matesMissed = found.filter((x) => x.mate).length;
  return {
    id: detail.id, t: detail.t || 0, human: detail.human, opp: detail.botName || summary.opp || '', bot: detail.bot || 0,
    result: detail.result || 'unknown', how: detail.how || '', opening: summary.opening || '', fullMoves: Math.ceil(moves.length / 2),
    moves, moments, curve: curveOf(curve, moves.length, detail.result), accuracy: accuracyOf(mine.map((x) => x.d)), losses: mine.map((x) => x.d),
    counts: { mine: mine.length, best: count('best'), blunders: count('blunder'), mistakes: count('mistake'), inaccuracies: count('inaccuracy'), strong: found.filter((x) => x.kind === 'strong').length },
    habits: {
      first: standard && detail.human === 'w' && mine[0] ? mine[0].san : null,
      knightsHome: standard && mine.length >= 8 && !first8.some((s) => s[0] === 'N'),
      castled: mine.some((x) => x.san.startsWith('O-O')),
      long: standard && mine.length >= 12,
    },
    free: { offered: summary.freeOffered || 0, taken: summary.freeTaken || 0 },
    mates: { found: matesFound, missed: matesMissed },
  };
}

// Several games together: the numbers, what goes well and what costs most. Each point carries the moves that show it.
export function overall(reports) {
  const n = reports.length;
  const sum = (f) => reports.reduce((a, r) => a + f(r), 0);
  const ref = (g, m) => ({ g, ply: m.ply, label: n > 1 ? T`Game ${g + 1}: ${`${m.no} ${m.san}${m.glyph}`}` : `${m.no} ${m.san}${m.glyph}` });
  const refs = (test) => reports.flatMap((r, g) => r.moments.filter(test).map((m) => ref(g, m)));
  const tiles = {
    games: n, wins: reports.filter((r) => r.result === 'win').length, losses: reports.filter((r) => r.result === 'loss').length, draws: reports.filter((r) => r.result === 'draw').length,
    blunders: sum((r) => r.counts.blunders), mistakes: sum((r) => r.counts.mistakes), best: sum((r) => r.counts.best), mine: sum((r) => r.counts.mine),
    accuracy: accuracyOf(reports.flatMap((r) => r.losses)),
  };
  const good = []; const bad = [];
  const offered = sum((r) => r.free.offered); const taken = sum((r) => r.free.taken);
  const found = sum((r) => r.mates.found); const missed = sum((r) => r.mates.missed);

  if (offered >= 3 && taken / offered >= 0.75) good.push({ text: T`You take what is free: ${taken} of ${offered} chances.`, refs: [] });
  if (found && !missed) good.push({ text: found === 1 ? T('You found the mate in one when it was there.') : T`You found every mate in one: ${found} of ${found}.`, refs: [] });
  if (tiles.mine) good.push({ text: T`${tiles.best} of your ${tiles.mine} moves were the engine's own first choice.`, refs: [] });
  const strong = refs((m) => m.kind === 'strong');
  if (strong.length) good.push({ text: T('Moves the engine singled out as strong:'), refs: strong });

  // The slips with a name, most frequent first; then the ones without a single clear cause.
  const groups = new Map();
  reports.forEach((r, g) => r.moments.forEach((m) => {
    if (m.kind !== 'blunder' && m.kind !== 'mistake') return;
    const key = m.tag || 'other';
    if (!groups.has(key)) groups.set(key, { rule: m.rule, refs: [] });
    groups.get(key).refs.push(ref(g, m));
  }));
  const named = [...groups.entries()].filter(([k]) => k !== 'other').sort((a, b) => b[1].refs.length - a[1].refs.length).slice(0, 3);
  for (const [tag, x] of named) bad.push({ text: `${Coach.TAG_LABEL[tag] || tag}: ${W.times(x.refs.length)}.`, rule: Coach.RULES[tag] || x.rule, refs: x.refs });
  if (missed) bad.push({ text: missed === 1 ? T('A mate in one went unplayed.') : T`Mates in one went unplayed: ${missed}.`, rule: T('Look at every check before you move. One of them may be mate.'), refs: refs((m) => m.mate) });
  const other = groups.get('other');
  if (other) bad.push({ text: other.refs.length === 1 ? T('One move let the position slip without one clear cause.') : T`${other.refs.length} moves let the position slip without one clear cause.`, rule: other.rule, refs: other.refs });
  if (offered >= 3 && taken / offered < 0.75) bad.push({ text: T`Free material left on the board: you took ${taken} of ${offered} chances.`, rule: '', refs: [] });

  // Opening habits, said only when they show in at least half of the games they could show in.
  const white = reports.filter((r) => r.habits.first);
  const sideStart = white.filter((r) => !CENTRE.has(r.habits.first));
  if (sideStart.length && sideStart.length * 2 >= white.length) {
    const which = [...new Set(sideStart.map((r) => `1. ${r.habits.first}`))].join(', ');
    bad.push({ text: sideStart.length === 1 ? T`As White you began with a side move (${which}).` : T`As White you began ${sideStart.length} games with a side move (${which}).`, rule: T('Open with e4 or d4. A centre pawn takes space and lets your bishops out.'), refs: [] });
  }
  const home = reports.filter((r) => r.habits.knightsHome).length;
  if (home && home * 2 >= n) bad.push({ text: n === 1 ? T('Neither of your knights moved in your first eight moves.') : T`In ${home} of ${n} games neither of your knights moved in your first eight moves.`, rule: T('In the opening, bring out your knights and bishops before anything else.'), refs: [] });
  const long = reports.filter((r) => r.habits.long);
  const uncastled = long.filter((r) => !r.habits.castled).length;
  if (uncastled && uncastled * 2 >= long.length) bad.push({ text: long.length === 1 ? T('You did not castle.') : T`You castled in ${long.length - uncastled} of ${long.length} games.`, rule: T('Castle early. It puts your king behind pawns and brings a rook into play.'), refs: [] });

  return { tiles, good, bad };
}
