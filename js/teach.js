// How the coach teaches. Plain logic with no access to the page, so it can be tested on its own:
// the ideas he explains, the questions he asks, what he remembers about the learner,
// which puzzles come next, what he says after a game, and what the AI coach is told.

import { Chess } from './lib.js';
import { NAME, opp, moveFacts, hanging, mateThreats, material } from './analysis.js';
import { GIVEAWAYS, TAG_LABEL, reasons, whatChanged } from './coach.js';
import { PUZZLES, THEMES } from './puzzles.js';
import { STAGES, focus, metrics, pickPuzzles, themeProgress } from './plan.js';
import { t as T, L as W, lang, LANGS } from './i18n.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const times = W.times;
const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

/* ================= the ideas ================= */

// Each idea in the same four parts: its name, what it is in plain words, how to spot it on
// the board, and the question to ask yourself. Lessons, hints and "explain simpler" all draw on these.
export const CONCEPTS = {
  free: {
    name: T('A free piece'),
    plain: T('A piece is free when you can take it and lose nothing: either nothing defends it, or what you take is worth more than what you give up.'),
    spot: T('After every move of theirs, look at each piece of theirs that you attack and ask what would take back.'),
    ask: T('What can I take, and what takes back?'),
  },
  save: {
    name: T('A piece in danger'),
    plain: T('When one of your pieces can be taken for nothing you have four answers: move it away, take the attacker, block the line, or defend it. Defending only works if the attacker is worth at least as much as your piece.'),
    spot: T('After their move, follow the lines of the piece that moved, and the line it opened behind it. See what each one hits.'),
    ask: T('What did their last move attack?'),
  },
  safety: {
    name: T('A safe square'),
    plain: T('A square is safe for your piece when nothing of theirs can take it there, or when taking it would cost them more than they win. Most pieces are lost by being put on a square that was already attacked.'),
    spot: T('Before you let go of the piece, look at its new square from their side: which of their pieces reach it, and what would take back?'),
    ask: T('Is the square I am moving to attacked?'),
  },
  guard: {
    name: T('A defender has a job'),
    plain: T('A piece that defends another piece is busy. If it moves away, the piece it was guarding can be taken.'),
    spot: T('Before moving a piece, look at what it protects right now. If that is something under attack, make it safe first.'),
    ask: T('What is this piece guarding?'),
  },
  mate1: {
    name: T('Checkmate'),
    plain: T('Checkmate needs three things at once: the king is in check, it has no safe square to step to, and the check cannot be blocked or the checking piece taken.'),
    spot: T('Look at every check you have. For each one ask where the king can go, what can block, and what can take your piece.'),
    ask: T('Which checks do I have?'),
  },
  count: {
    name: T('Counting a capture'),
    plain: T('On a defended piece, count. If more of your pieces attack the square than their pieces defend it, the capture usually wins, as long as you take with your cheapest piece first.'),
    spot: T('Count your attackers and their defenders on that one square, then compare values: never start with the queen if a pawn can do it.'),
    ask: T('How many attack it, how many defend it, and what is each worth?'),
  },
  defend: {
    name: T('Stopping a mate threat'),
    plain: T('When they threaten checkmate next move, nothing else matters. Take the piece that would give mate, block or cover the square it needs, or give your king a way out.'),
    spot: T('Before every move, look at the checks they would have. If one of them leaves your king without a square, that is the threat to stop.'),
    ask: T('What checks do they have, and where would my king go?'),
  },
  fork: {
    name: T('A fork'),
    plain: T('A fork is one move that attacks two things at once. They can only save one, so you win the other. A fork that gives check is the strongest, because the king has to move.'),
    spot: T('Look for two of their pieces that one of your pieces could attack from the same square, above all when one is the king or is undefended. Knights and queens fork most often.'),
    ask: T('Is there one square from which I hit two things?'),
  },
  pin: {
    name: T('A pin or a skewer'),
    plain: T('Both use a line. In a pin, the piece in front cannot move without losing the more valuable one behind it. In a skewer the valuable piece is in front: it has to move, and you take what stood behind.'),
    spot: T('Whenever two of their pieces stand on the same file, rank or diagonal, check whether your bishop, rook or queen can get onto that line.'),
    ask: T('Are two of their pieces lined up?'),
  },
  discovered: {
    name: T('A discovered attack'),
    plain: T('One of your pieces stands in front of your own bishop, rook or queen. When it moves away, the piece behind attacks along the open line, and the piece that moved can make a second threat at the same time.'),
    spot: T('Look for your own pieces lined up on a file, rank or diagonal with one of theirs at the far end. The piece in the middle is the one to move.'),
    ask: T('Which of my pieces is blocking another one?'),
  },
  mate2: {
    name: T('Mate in two'),
    plain: T('A forced mate in two starts with a move they have very few answers to, almost always a check. You have to see their answers and your mating move before you play the first one.'),
    spot: T('Start with your checks. For each one, list every reply, and look for a second move that mates against all of them.'),
    ask: T('After my check, what can they do, and do I mate next?'),
  },
  stalemate: {
    name: T('Stalemate'),
    plain: T('If it is their move, their king is not in check and they have no legal move at all, the game is a draw, however far ahead you are.'),
    spot: T('When they are down to a king and a few stuck pawns, check before every move that the king still has a square, or give check.'),
    ask: T('After my move, can they still move something?'),
  },
  blundercheck: {
    name: T('The blunder check'),
    plain: T('Most games at this level are lost in a single move. A five-second check before every move catches almost all of it: their checks, their captures, their threats.'),
    spot: T('Decide on your move, then look at the board as if you were them and it were their turn.'),
    ask: T('If I play this, what is their best check or capture?'),
  },
};

const TAG_CONCEPT = {
  hung_piece: 'safety', moved_defender: 'guard', ignored_threat: 'save', bad_trade: 'count', missed_capture: 'free',
  missed_mate: 'mate1', allowed_mate: 'defend', allowed_fork: 'fork', allowed_tactic: 'pin', missed_tactic: 'fork',
  stalemate: 'stalemate', other: 'blundercheck',
};
// The puzzle theme that trains each kind of slip.
const TAG_THEME = {
  hung_piece: 'save', moved_defender: 'save', ignored_threat: 'save', bad_trade: 'count', missed_capture: 'free',
  missed_mate: 'mate1', allowed_mate: 'mate1', allowed_fork: 'fork', allowed_tactic: 'pin', missed_tactic: 'fork',
};
const TACTICAL = ['mate', 'capture', 'fork', 'skewer', 'pin', 'discovered', 'defence', 'saved'];

export const conceptOfTag = (tag) => TAG_CONCEPT[tag] || 'blundercheck';

// The idea behind a good move, from the kind of its first reason. Null for quiet moves.
export function conceptOfMove(f, extra = {}) {
  const r = reasons(f, extra)[0];
  if (!r || !TACTICAL.includes(r.kind)) return null;
  if (r.kind === 'mate') return f.mate ? 'mate1' : 'mate2';
  if (r.kind === 'capture') return f.capture && f.capture.defended ? 'count' : 'free';
  return { fork: 'fork', skewer: 'pin', pin: 'pin', discovered: 'discovered', defence: 'defend', saved: 'save' }[r.kind];
}

/* ================= what the coach knows about the learner ================= */

const readSkill = (profile, key) => ((profile.skills || {})[key]) || { seen: 0, right: 0, recent: [] };

// key: 'threat' (spotting what their move changed), 'guard' (seeing why a move fails), 'why' (naming the idea).
export function recordSkill(profile, key, ok) {
  const all = profile.skills || (profile.skills = {});
  const k = all[key] || (all[key] = { seen: 0, right: 0, recent: [] });
  k.seen += 1;
  if (ok) k.right += 1;
  k.recent.push(ok ? 1 : 0);
  if (k.recent.length > 12) k.recent.shift();
  return k;
}

export function skillRate(profile, key, min = 5) {
  const k = readSkill(profile, key);
  return k.recent.length >= min ? avg(k.recent) : null;
}

// How many times this slip has come up lately, as one sentence, or '' when it is not a pattern.
export function repeatNote(tag, games, recs = []) {
  if (!tag || tag === 'other') return '';
  const now = recs.filter((r) => r.tag === tag && !r.guarded && !r.undone).length;
  const before = games.filter((g) => g.kind === 'game' || g.kind === 'free' || g.kind === 'import').slice(-5);
  const prev = before.reduce((a, g) => a + ((g.tags && g.tags[tag]) || 0), 0);
  if (now >= 2) return T`That is ${times(now)} in this game${prev ? T`, and ${times(prev)} in the ${before.length === 1 ? T('game') : T`${before.length} games`} before it` : ''}.`;
  if (prev >= 2) return T`It also happened ${times(prev)} in your last ${before.length === 1 ? T('game') : T`${before.length} games`}. This is the habit to fix first.`;
  return '';
}

// Up to three sentences the coach opens a session with: the numbers, the main slip, and how his questions are going.
export function briefing(data) {
  const stage = Math.min(data.profile.stage || 1, STAGES.length);
  const m = metrics(data.games.list);
  const f = focus(data.games.list);
  const out = [];
  if (m.n >= 2) {
    out.push(stage === 1 ? T`Your last ${m.n} games: ${m.giveaways.toFixed(1)} pieces given away per game (the target is 0.5 or fewer)${m.freeOffered >= 3 ? T`, and ${pct(m.freeRate)} of free pieces taken (target 90%)` : ''}.`
      : stage === 2 ? T`Your last ${m.n} games: ${m.tacticsMissed.toFixed(1)} tactics missed or allowed per game (the target is 0.5 or fewer).`
        : T`Your last ${m.n} games: ${m.blunders.toFixed(1)} blunders per game.`);
  }
  if (f && f.count >= 2) out.push(T`Your most common slip: ${f.label.toLowerCase()}, ${times(f.count)} in ${f.games} game${f.games === 1 ? '' : 's'}. ${f.rule}`);
  const rate = skillRate(data.profile, 'threat');
  if (rate !== null) out.push(T`When I ask what their move changed, you get it first time ${pct(rate)} of the time.${rate >= 0.8 ? T(' Good, so I ask less often now.') : ''}`);
  return out;
}

/* ================= questions the coach asks ================= */

function kingSquare(fen, color) {
  const rows = fen.split(' ')[0].split('/');
  const want = color === 'w' ? 'K' : 'k';
  for (let r = 0; r < 8; r++) {
    let file = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) { file += Number(ch); continue; }
      if (ch === want) return 'abcdefgh'[file] + (8 - r);
      file += 1;
    }
  }
  return null;
}

// "What did their move change?" o = facts of the opponent's move, so in o "my" is the opponent
// and "their" is the learner. answers = squares the learner may tap; empty means the right answer is Nothing.
export function threatQuestion(o) {
  if (!o || o.mate || o.stalemate || o.check) return null;
  const w = whatChanged(o);
  const danger = o.theirHangAfter.map((t) => t.square);
  const mating = o.myMatesNext.length ? [...o.myMatesNext.map((m) => m.from), kingSquare(o.fenAfter, o.them)].filter(Boolean) : [];
  const loose = o.myHangAfter.map((h) => h.square);
  const answers = [...new Set([...danger, ...mating, ...loose])];
  let nudge;
  if (mating.length) nudge = T('Not that. Look at your king: which of their pieces could give check next move, and would the king have a square?');
  else if (danger.length) {
    nudge = o.theirHangAfter[0].taker.square === o.to
      ? T`Not that. Look at their ${NAME[o.promotion || o.piece]} on ${o.to}: what can it take from there?`
      : T('Not that. The piece that moved is not the only one to check. Did the move open a line behind it, or leave one of your pieces short of defenders?');
  } else nudge = T('Not that. Look at their side: did the move leave one of their own pieces without enough defenders?');
  return {
    title: T`Their move: ${o.san}`,
    prompt: T('Before you move, tap what it changed: your piece in danger, or their piece you can win. Nothing changed? Press Nothing.'),
    answers, nudge,
    critical: danger.length > 0 || mating.length > 0, mate: mating.length > 0,
    quiet: !o.capture,
    reveal: { lines: w.lines, shapes: w.shapes, rule: w.hasThreat ? w.rule : undefined, hasThreat: w.hasThreat, hasChance: w.hasChance },
  };
}

// Whether to ask this time. He asks at every real threat until the learner is reliable, then fades.
// state: { asked, nullAsked, lastAskedTurn, turn, moveNumber } for the current game.
export function askPolicy(profile, q, state, rnd = Math.random) {
  if (!q || (profile.settings && profile.settings.questions === false)) return false;
  if (state.asked >= 10) return false;
  const rate = skillRate(profile, 'threat', 8);
  const base = rate === null || rate < 0.8 ? 1 : rate < 0.92 ? 0.5 : 0.25;
  if (q.answers.length === 0) {
    // Now and then he asks when nothing changed, so a question is not itself the clue.
    if (!q.quiet || state.moveNumber < 4 || state.nullAsked >= 2 || state.turn - state.lastAskedTurn < 2) return false;
    return rnd() < (base === 1 ? 0.12 : 0.06);
  }
  // A mate threat is always worth a stop. Anything else is not asked on two of their moves in a row.
  if (q.critical && (q.mate || state.turn - state.lastAskedTurn >= 2)) return rnd() < base;
  if (q.critical) return false;
  if (state.turn - state.lastAskedTurn < 2) return false;
  return rnd() < base * 0.5;
}

// On the blunder guard: instead of "are you sure?", the learner finds what goes wrong.
export function guardQuestion(rec) {
  const d = rec.diag;
  if (!d || !d.reply) return null;
  if (rec.tag === 'allowed_mate') {
    return { prompt: T`After ${rec.san} they have a checkmate. Tap the piece of theirs that starts it.`, answers: [d.reply.from], nudge: T('Not that one. Go through every check they would have.') };
  }
  if (GIVEAWAYS.includes(rec.tag)) {
    return { prompt: T`After ${rec.san} they can win one of your pieces. Tap the piece you would lose.`, answers: [d.reply.to], nudge: T('Not that one. Check the square you just moved to, then anything that piece was guarding.') };
  }
  if (rec.tag === 'allowed_fork') {
    return { prompt: T`After ${rec.san} they have one move that attacks two of your pieces. Tap the piece of theirs that does it.`, answers: [d.reply.from], nudge: T('Not that one. Where can their knights and their queen jump next?') };
  }
  return null;
}

const WHY = {
  mate1: T('It is checkmate'),
  mate2: T('It forces checkmate'),
  free: T('It takes a piece that nothing defends'),
  count: T('It wins material: more attackers than defenders'),
  fork: T('It attacks two things at once'),
  pin: T('It pins a piece to something more valuable'),
  skewer: T('It attacks a valuable piece and wins the one behind it'),
  discovered: T('It uncovers an attack from another piece'),
  defend: T('It stops a checkmate threat'),
  save: T('It saves a piece that was under attack'),
};
const CLOSE = [['mate1', 'mate2'], ['free', 'count'], ['pin', 'skewer']]; // too alike to use as wrong answers for each other

// After a solved puzzle: "why does it work?" with one true answer and two false ones.
export function whyQuestion(f, extra = {}, rnd = Math.random) {
  const rs = reasons(f, extra);
  const keyOf = (r) => (r.kind === 'mate' ? (f.mate ? 'mate1' : 'mate2')
    : r.kind === 'capture' ? (f.capture && f.capture.defended ? 'count' : 'free')
      : { fork: 'fork', skewer: 'skewer', pin: 'pin', discovered: 'discovered', defence: 'defend', saved: 'save' }[r.kind]);
  if (!rs.length) return null;
  const right = keyOf(rs[0]);
  if (!right) return null;
  const trueKeys = new Set(rs.map(keyOf).filter(Boolean));
  for (const pair of CLOSE) if (pair.some((k) => trueKeys.has(k))) pair.forEach((k) => trueKeys.add(k));
  if (f.check || f.mate) { trueKeys.add('mate1'); trueKeys.add('mate2'); } // a check can look like a mate to a beginner
  // Two wrong answers that are not near-duplicates of each other.
  const pool = Object.keys(WHY).filter((k) => !trueKeys.has(k)).map((k) => ({ k, r: rnd() })).sort((a, b) => a.r - b.r).map((x) => x.k);
  const alike = (a, b) => CLOSE.some((pair) => pair.includes(a) && pair.includes(b));
  const wrong = pool.slice(0, 1);
  const second = pool.find((k) => k !== wrong[0] && !alike(k, wrong[0]));
  if (!wrong.length || !second) return null;
  wrong.push(second);
  const options = [{ text: WHY[right], ok: true }, ...wrong.map((k) => ({ text: WHY[k], ok: false }))]
    .map((o) => ({ o, r: rnd() })).sort((a, b) => a.r - b.r).map((x) => x.o);
  return { prompt: T`Why does ${f.san} work?`, options, answer: WHY[right] };
}

/* ================= lessons and the order puzzles come in ================= */

export const THEME_ORDER = ['free', 'save', 'mate1', 'count', 'fork', 'pin', 'discovered', 'mate2'];
const EXAMPLE_KIND = { free: ['capture'], save: ['saved'], mate1: ['mate'], count: ['capture'], fork: ['fork'], pin: ['pin', 'skewer'], discovered: ['discovered'] };

const exampleCache = {};
// A clean position to demonstrate the idea on: the first puzzle of the theme whose solution shows exactly that idea.
// Examples picked by hand where the first clean one in the pool did not show the idea paying off:
// a knight fork with check that wins a rook, a pin that wins the queen, a discovered attack that wins the queen.
const EXAMPLE_ID = { fork: 'L03ZLx', pin: 'p078', discovered: 'p083' };

export function examplePuzzle(theme) {
  if (exampleCache[theme]) return exampleCache[theme];
  const chosen = EXAMPLE_ID[theme] && PUZZLES.find((p) => p.id === EXAMPLE_ID[theme] && p.theme === theme);
  if (chosen) { exampleCache[theme] = chosen; return chosen; }
  const pool = PUZZLES.filter((p) => p.theme === theme);
  const wanted = EXAMPLE_KIND[theme];
  let pick = pool[0] || null;
  if (wanted) {
    // Cleanest first: the idea is the only thing going on, and a piece in danger is saved by simply moving it.
    let bestScore = -1;
    for (const p of pool.slice(0, 12)) {
      const f = moveFacts(p.fen, p.best);
      const rs = f ? reasons(f) : [];
      if (!rs.length || !wanted.includes(rs[0].kind)) continue;
      let score = rs.length === 1 ? 2 : 0;
      if (theme === 'save') score += { moved: 2, captured: 1 }[f.saved[0] && f.saved[0].how] || 0;
      if (!f.check) score += 1;
      if (score > bestScore) { bestScore = score; pick = p; }
    }
  }
  exampleCache[theme] = pick;
  return pick;
}

export function lesson(theme) {
  const c = CONCEPTS[theme];
  const ex = examplePuzzle(theme);
  if (!c || !ex) return null;
  return { theme, title: THEMES[theme].title, concept: c, example: ex };
}

export function themeState(profile, theme) {
  const pr = themeProgress(profile, theme);
  const tally = profile.puzzles || {};
  const tried = PUZZLES.filter((p) => p.theme === theme && tally[p.id]).length;
  const introduced = Boolean((profile.lessons || {})[theme]);
  const settled = introduced && tried >= Math.min(4, pr.total) && (pr.rate ?? 0) >= 0.6;
  return { ...pr, tried, introduced, settled };
}

// The day's puzzles. One new idea at a time: a lesson, then that idea on its own with its name showing;
// once it is reliable it moves into the mixed pile, where the name is hidden as in a real game.
export function dailySet(profile, stage, n, rnd = Math.random) {
  const open = THEME_ORDER.filter((k) => stage > 3 || THEMES[k].stage <= stage).filter((k) => PUZZLES.some((p) => p.theme === k));
  const st = Object.fromEntries(open.map((k) => [k, themeState(profile, k)]));
  const working = open.filter((k) => st[k].introduced && !st[k].settled);
  const next = open.find((k) => !st[k].introduced);
  const known = open.filter((k) => st[k].introduced);
  const fresh = profile.focusTheme && Date.now() - (profile.focusTheme.t || 0) < 4 * 86400000; // homework from a game lasts a few days
  const hw = fresh && known.includes(profile.focusTheme.theme) ? profile.focusTheme.theme : null;

  let lessonTheme = null; let primary = null;
  if (!working.length && next) { lessonTheme = next; primary = next; }
  else if (hw) primary = hw;
  else if (working.length) primary = working.slice().sort((a, b) => (st[a].rate ?? 0) - (st[b].rate ?? 0))[0];

  const used = new Set();
  const take = (list) => { list.forEach((p) => used.add(p.id)); return list; };
  const example = lessonTheme ? examplePuzzle(lessonTheme) : null;
  if (example) used.add(example.id);
  const cards = [];
  if (primary) {
    const want = lessonTheme ? Math.min(n, 4) : Math.max(1, Math.ceil(n * 0.6));
    const main = take(pickPuzzles(profile, { theme: primary, n: want, exclude: used }, rnd));
    cards.push(...main.map((p) => ({ p, hide: Boolean(st[primary].settled) })));
  }
  const reviewThemes = known.filter((k) => k !== primary);
  if (cards.length < n && reviewThemes.length) {
    const extra = stage >= 2 && known.includes('save') ? ['defend'] : [];
    const rest = take(pickPuzzles(profile, { themes: [...reviewThemes, ...extra], n: n - cards.length, exclude: used }, rnd));
    cards.push(...rest.map((p) => ({ p, hide: p.theme === 'defend' || Boolean(st[p.theme] && st[p.theme].settled) })));
  }
  if (cards.length < n && primary) {
    const more = take(pickPuzzles(profile, { theme: primary, n: n - cards.length, exclude: used }, rnd));
    cards.push(...more.map((p) => ({ p, hide: Boolean(st[primary].settled) })));
  }
  const count = cards.length;
  const title = primary ? THEMES[primary].title.toLowerCase() : '';
  const label = !count ? '' : lessonTheme ? T`a new idea, "${title}", then ${count} puzzle${count === 1 ? '' : 's'}`
    : primary ? T`${count} puzzle${count === 1 ? '' : 's'}, mostly "${title}"`
      : T`${count} mixed puzzle${count === 1 ? '' : 's'}`;
  return { lesson: lessonTheme, primary, homework: Boolean(hw && primary === hw), cards, label };
}

/* ================= showing a line on the board ================= */

function validLine(fen, ucis) {
  const c = new Chess(fen); const out = [];
  for (const u of ucis) {
    if (!u) break;
    try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); out.push(u); } catch { break; }
    if (c.isGameOver()) break;
  }
  return out;
}

// The learner's move and how it is punished. A capture or a mate shows the damage in two moves;
// a fork or a pin needs the follow-up as well.
export function punishLine(rec) {
  const line = (rec.line && rec.line.length > 1 ? rec.line : [rec.uci, rec.reply]).filter(Boolean);
  if (line.length < 2) return null;
  const f = moveFacts(rec.fen, line[0]);
  const reply = f ? moveFacts(f.fenAfter, line[1]) : null;
  if (!reply) return null;
  const n = rec.replyMate ? 2 * rec.replyMate : reply.mate || reply.capture ? 2 : 4;
  const out = validLine(rec.fen, line.slice(0, n));
  return out.length >= 2 ? out : null;
}

// The best move and as much of what follows as the idea needs: to the mate if there is one;
// three moves for a fork, pin or discovered attack (the threat, their answer, the win);
// otherwise the move itself and any captures that answer it.
export function bestLine(fen, pv, mateIn = 0, concept = null) {
  if (!pv || !pv.length) return null;
  const line = validLine(fen, pv.slice(0, mateIn ? 2 * mateIn - 1 : 3));
  if (!line.length) return null;
  if (mateIn || ['fork', 'pin', 'discovered'].includes(concept)) return line;
  const c = new Chess(fen); const out = [];
  for (const u of line) {
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (out.length && !m.captured) break;
    out.push(u);
  }
  return out;
}

const list = (items) => W.list(items);

// One sentence for one move of a demonstration, from the learner's point of view.
export function narrate(fen, uci, you) {
  const f = moveFacts(fen, uci);
  if (!f) return null;
  const mine = f.me === you;
  const who = mine ? T('You play') : T('They play');
  let tail = '';
  if (f.mate) tail = T(' Checkmate.');
  else {
    if (f.capture) tail += mine ? T` That takes their ${NAME[f.capture.type]}.` : T` That takes your ${NAME[f.capture.type]}.`;
    if (f.fork) {
      const names = f.fork.targets.map((t) => (t.type === 'k' ? (mine ? W.theirKing : W.yourKing) : (mine ? W.theirs(t) : W.yours(t))));
      tail += T` It attacks ${list(names)} at once.`;
    } else if (f.check) tail += T(' Check.');
    if (!tail && !mine && f.saved.length) tail = T(' They get out of the way.');
  }
  return { text: `${T`${who} ${f.san}.`}${tail}`, from: f.from, to: f.to, fenAfter: f.fenAfter, san: f.san, check: f.check, capture: Boolean(f.capture), mine };
}

/* ================= after the game ================= */

export const standing = (w) => (w >= 85 ? T('winning') : w >= 65 ? T('clearly better') : w >= 55 ? T('a little better') : w > 45 ? T('about level') : w > 35 ? T('a little worse') : w > 15 ? T('clearly worse') : T('losing'));

// One lesson per game: the turning point, one thing to keep, one thing to fix, the trend, and the homework.
// game: the saved summary; recs: this game's move records; prior: games finished before this one;
// good: { san, ply, text } for the best thing the learner did, or null.
export function debrief({ game, recs, how, prior, stage, good, imported = false }) {
  const valid = recs.filter((r) => !r.guarded && !r.undone);
  const moveNo = (r) => Math.ceil(r.ply / 2);
  const lines = [how, `${T`Blunders ${game.blunders}, mistakes ${game.mistakes}, inaccuracies ${game.inaccuracies}.`}${imported ? '' : T` Hints on ${game.hints} move${game.hints === 1 ? '' : 's'}.`}`];
  if (game.asked) lines.push(T`My questions: ${game.askedRight} of ${game.asked} right first time.`);

  const worst = valid.filter((r) => r.drop >= 15).sort((a, b) => b.drop - a.drop)[0];
  if (worst) {
    const a = standing(worst.winBefore); const b = standing(worst.winBefore - worst.drop);
    if (a !== b) lines.push(T`Turning point: move ${moveNo(worst)}, ${worst.san}. Before it you were ${a}; after it, ${b}.`);
  }
  if (good) lines.push(T`Keep: move ${Math.ceil(good.ply / 2)}, ${good.san}. ${good.text}`);

  const top = Object.entries(game.tags || {}).filter(([t]) => t !== 'other').sort((a, b) => b[1] - a[1])[0];
  const before = prior.filter((g) => g.kind === 'game' || g.kind === 'free' || g.kind === 'import').slice(-5);
  let theme = null; let rule;
  if (top) {
    const [tag, n] = top;
    const gamesWith = before.filter((g) => g.tags && g.tags[tag]).length;
    lines.push(T`Fix: ${TAG_LABEL[tag].toLowerCase()}, ${times(n)} this game${gamesWith ? T`, and it came up in ${gamesWith} of your ${before.length === 1 ? T('last game') : T`${before.length} games before it`}` : ''}.`);
    rule = CONCEPTS[conceptOfTag(tag)].ask;
    const t = TAG_THEME[tag];
    if (t && (stage > 3 || THEMES[t].stage <= stage) && PUZZLES.some((p) => p.theme === t)) theme = t;
  } else if (game.plies >= 16 && game.blunders === 0) {
    lines.push(T('Nothing big to fix: you did not give a piece away or miss a simple win.'));
  }

  const give = (g) => GIVEAWAYS.reduce((a, t) => a + ((g.tags && g.tags[t]) || 0), 0);
  if (before.length >= 2) {
    const past = before.slice(-4);
    lines.push(stage <= 1
      ? T`Pieces given away: ${give(game)} this game. The ${past.length} before it: ${past.map(give).join(', ')}.`
      : T`Blunders: ${game.blunders} this game. The ${past.length} before it: ${past.map((g) => g.blunders).join(', ')}.`);
  }
  if (theme) lines.push(T`Homework: your next puzzles lean on "${THEMES[theme].title.toLowerCase()}", which trains exactly this.`);
  return { lines, ask: rule, theme, tag: top ? top[0] : null };
}

/* ================= a game pasted in from somewhere else ================= */

// Comments, side lines and annotation marks are dropped, so that only headers and the main line remain.
function stripPgn(text) {
  let t = text.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  let prev;
  do { prev = t; t = t.replace(/\([^()]*\)/g, ' '); } while (t !== prev);
  return t.replace(/\$\d+/g, ' ').replace(/[!?]+/g, '').replace(/\d+\.{3}/g, ' ');
}

// Reads PGN, or plain moves such as "1. e4 e5 2. Nf3". Returns { ok, startFen, moves (SAN), headers } or { ok: false, error }.
export function parseGame(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, error: T('Paste the moves of a game first.') };
  for (const t of [raw, stripPgn(raw)]) {
    const c = new Chess();
    try { c.loadPgn(t, { strict: false }); } catch { continue; }
    const verbose = c.history({ verbose: true });
    if (!verbose.length) continue;
    const h = typeof c.getHeaders === 'function' ? c.getHeaders() : c.header();
    return { ok: true, startFen: verbose[0].before, moves: verbose.map((m) => m.san), headers: { white: h.White || '', black: h.Black || '', result: h.Result || '', elo: { w: Number(h.WhiteElo) || 0, b: Number(h.BlackElo) || 0 }, date: h.UTCDate || h.EndDate || h.Date || '', time: h.UTCTime || h.EndTime || '' } };
  }
  return { ok: false, error: T('I could not read that as a chess game. Paste the PGN, or the moves written like "1. e4 e5 2. Nf3 Nc6".') };
}

/* ================= a plan in plain words ================= */

const HOME = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } };

// Two or three aims for the next few moves, safety first. General guidance only: it names what is
// in danger (which "What changed?" shows anyway) but never the move to play.
export function planAdvice(fen, you) {
  let chess;
  try { chess = new Chess(fen); } catch { return []; }
  const them = opp(you);
  const aims = [];
  if (mateThreats(fen, them).length) aims.push(T('Stop their checkmate threat. Nothing else matters until that is done.'));
  const mine = hanging(fen, you);
  if (mine.length) aims.push(T`Make your ${NAME[mine[0].type]} on ${mine[0].square} safe: it can be taken.`);
  if (hanging(fen, them).length) aims.push(T('Something of theirs can be won. Go through every capture you have and count.'));
  const lead = material(chess, you) - material(chess, them);
  const moveNumber = Number(fen.split(' ')[5]) || 1;
  const atHome = [...HOME[you].n, ...HOME[you].b].filter((sq) => { const p = chess.get(sq); return p && p.color === you && (p.type === 'n' || p.type === 'b'); }).length;
  const rights = fen.split(' ')[2];
  const canCastle = you === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  let heavy = 0;
  for (const row of chess.board()) for (const c of row) if (c && c.type !== 'p' && c.type !== 'k') heavy += 1;
  const endgame = heavy <= 4;
  if (!endgame && moveNumber <= 15 && (atHome > 0 || canCastle)) {
    aims.push(T`Finish getting ready: ${atHome ? T`${atHome} knight${atHome === 1 ? '' : 's'} or bishop${atHome === 1 ? '' : 's'} still at home` : T('your pieces are out')}${canCastle ? T(', and your king is not castled yet') : ''}.`);
  }
  if (lead >= 3) aims.push(T('You are ahead in material: trade pieces, not pawns, and keep everything defended. A simpler position wins itself.'));
  else if (lead <= -3) aims.push(T('You are behind in material: avoid trades, keep your pieces active and make threats. Their mistake is your chance.'));
  if (endgame) aims.push(T('With few pieces left, walk your king towards the centre and push a pawn that has no enemy pawn in front of it.'));
  const opening = aims.some((a) => a.startsWith('Finish getting ready'));
  if (aims.length < 2) {
    aims.push(opening ? T('In the opening: a pawn in the centre, then knights and bishops, then castle. Move each piece once before moving any piece twice.')
      : T('No fires to put out: find the piece of yours doing the least and give it a better square.'));
  }
  return aims.slice(0, 3);
}

/* ================= what the AI coach is told ================= */

const INTENT = {
  ask: '',
  thinking: T('The move under "His last move" was a mistake, and the position below is the one BEFORE he played it. In his question he tells you what he was trying to do. First say in one clause what was reasonable about his idea. Then show what the idea missed, using the facts below, and give him the one check that would have caught it. No lecture.'),
  simpler: T('He did not follow what you last told him (below). Say the same thing again in simpler words, as if he learned how the pieces move yesterday. Use one concrete picture from this board.'),
  deeper: T('He wants to go one level deeper on what you last told him (below): the general idea behind it, how to recognise it in other positions, and the usual way beginners miss it.'),
  opening: T('He asks about an opening. Answer from general chess knowledge: where the name comes from, who is known for it, the main idea in plain words, and whether it suits a beginner. Keep to 110 words.'),
  plan: T('He asks what his plan should be. Give two or three aims for the next few moves in order of priority, safety first, built on the aims and facts listed. Do not give a specific move.'),
};

// p: everything known about the position and the learner, gathered by the page.
export function coachPrompt(p) {
  const rules = [
    `You are a chess coach teaching one adult beginner. He is on stage ${p.stage} of ${STAGES.length} (${p.stageTitle}). You are patient, exact and brief.${lang === 'en' ? '' : ` Always answer in ${LANGS[lang]}; keep squares and moves in Latin letters.`}`,
    'How you teach:',
    '- One idea per answer. Plain text, no markdown, at most 110 words. Piece names and squares, no engine jargon, no evaluation numbers.',
    '- Give the reason, not just the move: name the pattern in plain words, say what to look at on the board, and end with the question he should ask himself to find it alone next time.',
    p.training
      ? '- This is a training game. Do not tell him which move to play. Point him at what to look at and ask one guiding question. If he says he gives up, tell him to press Hint.'
      : '- If he asks for the answer directly, give it and then the reason.',
    '- Show, do not tell. He learns from the board, and your words are only the caption. Whenever your answer is about a move, a line, a threat or which squares are covered, and always when he asks you to show something or asks "what if" or "what happens next", call show_on_board with the steps BEFORE you write. After showing, write at most three short sentences: what he just saw, and the question to ask himself next time. Do not list the moves again in words.',
    '- If his question shows a misunderstanding, correct it kindly with the concrete squares.',
    '- If his recurring problem below is the cause, say so in a short clause.',
    'Truthfulness about THIS position: what is attacked, what a move does and which move is best must come only from this packet or from your look-up tools. Do not name a move, capture or tactic on this board that is not in the engine lines, the detected facts or a tool answer. If they do not answer the question, say what you can see and suggest he pings the piece or presses Hint.',
    'General chess knowledge is welcome: opening names and their ideas, famous players and games, chess history, sayings and slang. Use what you know, keep it short, and say so when you are not sure. If he describes an opening by its moves, name it.',
  ];
  const out = [
    ...rules, '',
    INTENT[p.intent] || '',
    p.lastExplain ? `What you last told him (it is on his screen): ${p.lastExplain}` : '',
    p.concept ? `Notes on the idea: ${p.concept.name}. ${p.concept.plain} How to spot it: ${p.concept.spot}` : '',
    '',
    p.focus || (p.skills || []).length ? `Student: ${p.focus ? `recurring problem: ${p.focus.toLowerCase()}. ` : ''}${(p.skills || []).join(' ')}`.trim() : '',
    p.notes && p.notes.length ? `Notes from past games:\n${p.notes.join('\n')}` : '',
    p.chat && p.chat.length ? `Earlier conversations:\n${p.chat.map((c) => `Q: ${c.q}\nA: ${c.a}`).join('\n')}` : '',
    '',
    `Position (FEN): ${p.fen}`,
    `WHICH SIDE HE IS: he plays ${p.youName}. The ${p.youName} pieces are his; the ${p.themName} pieces are the opponent's. Everything you say must be advice for ${p.youName}. In the facts below "he", "his" and "you" always mean ${p.youName}, and "they" means ${p.themName}.`,
    p.over ? 'The game on the board is over.'
      : p.hisTurn ? `It is his move now (${p.youName} to move).`
        : `It is the OPPONENT'S move now (${p.themName} to move). Do not suggest a ${p.themName} move as something he should play. If he asks what comes next, say what ${p.themName} is likely to do and how he, as ${p.youName}, should answer it.`,
    `Moves so far: ${p.moves || '(none)'}`,
    p.lastVerdict ? `His last move: ${p.lastVerdict}` : '',
    p.changed && p.changed.length ? `What the opponent's last move changed: ${p.changed.join(' ')}` : '',
    p.engineLines && p.engineLines.length ? `Engine lines from this position, best first for whoever is to move (${p.hisTurn ? 'he' : 'the opponent'} moves first in each):\n${p.engineLines.join('\n')}` : 'Engine lines: not available right now.',
    p.bestWhy && p.bestWhy.length ? `Why his best move works (detected facts): ${p.bestWhy.join(' ')}` : '',
    `His pieces that can be won right now: ${p.myHanging || 'none'}`,
    `Opponent pieces he can win right now: ${p.theirHanging || 'none'}`,
    `Checkmates the opponent threatens: ${p.theirMates || 'none'}`,
    `Checkmates he has: ${p.myMates || 'none'}`,
    p.aims && p.aims.length ? `Aims that fit this position: ${p.aims.join(' ')}` : '',
    p.opening ? `The opening on the board: ${p.opening}` : '',
    p.named && p.named.length ? `Openings his question may be about:\n${p.named.join('\n')}` : '',
    p.words && p.words.length ? `Chess words in his question, as this site defines them:\n${p.words.join('\n')}` : '',
    p.pointed && p.pointed.length ? `He pointed at these on the board, with the facts about each:\n${p.pointed.join('\n')}` : '',
    p.onBoard && p.onBoard.length ? `ON HIS BOARD RIGHT NOW: the line he describes is being played for him move by move, with these captions:\n${p.onBoard.join('\n')}\nDo not repeat the moves and do not call show_on_board for this line. In at most 60 words: say whether his idea works, and the one thing to take from it.` : '',
    '',
    `Question: ${p.question}`,
  ];
  return out.filter((x, i) => x !== '' || (i > 0 && out[i - 1] !== '')).join('\n');
}

// The packet for a question about a game that is over. His board replays what is listed under "On his board"
// while he reads the answer. p: { stage, stageTitle, intent: 'ask' | 'deeper', question, youName, themName, result,
// opponent, how, moves, verdicts[], found[], missed[], shown[], intro[], stretch, focus, skills[], notes[], chat[], words[] }
export function gamePrompt(p) {
  const out = [
    T`You are a chess coach teaching one adult beginner. He is on stage ${p.stage} of ${STAGES.length} (${p.stageTitle}). You are patient, exact and brief.${lang === 'en' ? '' : ` Always answer in ${LANGS[lang]}; keep squares and moves in Latin letters.`}`,
    T('He has finished a game and is asking about it. While you answer, his board replays what is listed under "On his board": their move before, his move, what it led to and what was there instead. Speak to what he is watching, in the order it is listed.'),
    T('How you teach:'),
    T('- Plain text, no markdown, at most 130 words. Piece names and squares, no engine jargon, no evaluation numbers.'),
    T('- Give the reason, not just the move: name the pattern in plain words, say what to look at on the board, and end with the one question he should ask himself to find it alone next time.'),
    T('- If his recurring problem below is the cause, say so in a short clause.'),
    T('Truthfulness: everything you say about this game must come from this packet or from a tool answer. Do not name a move, capture or tactic that is not in them. Call a move brilliant or great only if it is marked BRILLIANT or GREAT here.'),
    T('If your answer is about a move of his that is not on his board, call show_on_board with its move number first: his board will play it and you get the facts about it.'),
    T('General chess knowledge is welcome: opening names and their ideas, sayings. Keep it short.'),
    '',
    p.intent === 'deeper'
      ? T('He wants to go deeper into this game: the best moves in it, the ones he found and the ones he could have found. Take the moves on his board in order. For each say why it works, what made it hard to see, and the question that finds it. If nothing below is marked BRILLIANT or listed as a brilliant move he missed, say plainly that none was played and none was there to find. Do not invent one; use what is on his board instead.')
      : T('Answer his question about the game.'),
    '',
    p.focus || (p.skills || []).length ? `Student: ${p.focus ? T`recurring problem: ${p.focus.toLowerCase()}. ` : ''}${(p.skills || []).join(' ')}`.trim() : '',
    p.notes && p.notes.length ? T`Notes from past games:\n${p.notes.join('\n')}` : '',
    p.chat && p.chat.length ? T`Earlier conversations:\n${p.chat.map((c) => `Q: ${c.q}\nA: ${c.a}`).join('\n')}` : '',
    '',
    T`The game: ${p.result} as ${p.youName} against ${p.opponent}. ${p.how}`,
    T`WHICH SIDE HE IS: he played ${p.youName}. The ${p.youName} pieces were his; the ${p.themName} pieces were the opponent's. In the facts below "you" and "he" always mean ${p.youName}, and "they" means ${p.themName}.`,
    T`All the moves: ${p.moves}`,
    T`Your verdict on each of his moves:\n${p.verdicts.join('\n')}`,
    p.found.length ? T`Marked moves he played: ${p.found.join('; ')}.` : T('He played no move marked BRILLIANT or GREAT.'),
    p.missed.length ? T`Brilliant moves he missed: ${p.missed.join('; ')}.` : T('There was no brilliant move for him to miss.'),
    p.intro && p.intro.length ? T`What the page has already told him: ${p.intro.join(' ')}` : '',
    p.shown.length ? T`On his board, in this order:\n${p.shown.map((s, i) => `${i + 1}) ${s}`).join('\n')}` : p.stretch ? T`On his board: ${p.stretch}.` : T('On his board: nothing yet.'),
    p.words && p.words.length ? T`Chess words in his question, as this site defines them:\n${p.words.join('\n')}` : '',
    '',
    `Question: ${p.question}`,
  ];
  return out.filter((x, i) => x !== '' || (i > 0 && out[i - 1] !== '')).join('\n');
}

// The note the AI coach writes after a game. p: { stage, stageTitle, result, opponent, color, summary[], moments[], notes[], skills[] }
export function debriefPrompt(p) {
  return [
    `You are a chess coach writing a short note to one adult beginner after a game. He is on stage ${p.stage} of ${STAGES.length} (${p.stageTitle}).`,
    'Write 90 to 130 words of plain text, no markdown, no lists, speaking to him as "you".',
    'Say, in this order: how the game went in one sentence; the single most important lesson, tied to the actual move or moves listed below, and to his history if the same thing keeps happening; one thing he did well; and one question to ask himself before every move of the next game.',
    'Use ONLY the facts below. Do not name any move that is not listed. No evaluation numbers, no generic advice, no praise that the facts do not support.',
    '',
    `Game: ${p.result} as ${p.color} against ${p.opponent}.`,
    `Summary: ${p.summary.join(' ')}`,
    p.moments.length ? `His mistakes, in order:\n${p.moments.join('\n')}` : 'He made no mistake big enough to name.',
    p.notes.length ? `Earlier games:\n${p.notes.join('\n')}` : '',
    p.skills.length ? `What you know about him: ${p.skills.join(' ')}` : '',
  ].filter((x) => x !== '').join('\n');
}
