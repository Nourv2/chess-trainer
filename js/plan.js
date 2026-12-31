// The training plan: stages with measurable gates, the bot the learner should face next,
// and the spaced schedule for replaying his own mistakes.

import { BOTS } from './bots.js';
import { GIVEAWAYS, RULES, TAG_LABEL } from './coach.js';
import { PUZZLES, THEMES } from './puzzles.js';
import { t as T } from './i18n.js';

const DAY = 86400000;
const WINDOW = 10; // gates look at the last 10 games

export const DAILY_PUZZLES = 5;           // puzzles the plan asks for each day
export const HINT_BUDGET = [5, 4, 3, 2, 2]; // hints per training game, by stage

export const CLOCK_BY_STAGE = [0, 0, 15, 10, 10]; // minutes each in training games, by stage

// Drills come in three groups. "mate" and "endgame" are played against perfect defence;
// in "convert" the learner starts ahead against a strong bot (bot = index into the ladder) and has to win.
export const DRILL_GROUPS = [
  { id: 'mate', title: T('Checkmate drills'), note: T('Against perfect defence. The patterns that finish a game.') },
  { id: 'convert', title: T('Winning a won game'), note: T('You start ahead against a strong defender. Trade pieces, keep everything safe, then finish it. The coach still stops you before you give something back.') },
  { id: 'endgame', title: T('Basic endgames'), note: T('Against perfect defence. A pawn that becomes a queen wins the game.') },
];

export const DRILLS = [
  { id: 'kq', group: 'mate', title: T('Checkmate with king and queen'), fen: '8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', limit: 16, tip: T('Use the queen to shrink the box around their king, a knight\'s move away, then bring your own king up. Before every queen move, check that their king still has a square to go to: if it has none and is not in check, it is stalemate, a draw.') },
  { id: 'kr', group: 'mate', title: T('Checkmate with king and rook'), fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', limit: 28, tip: T('The rook cuts the king off; your king must face theirs before each check.') },
  { id: 'rr', group: 'mate', title: T('Ladder mate with two rooks'), fen: '8/8/8/3k4/8/8/8/R3K2R w - - 0 1', limit: 12, tip: T('One rook holds the line, the other checks on the next line. Repeat like climbing a ladder.'),
    demo: 'a1a4 d5e5 h1h5 e5e6 a4a6 e6e7 h5h7 e7e8 a6a8',
    steps: [T('One rook takes the whole line in front of their king: it cannot cross.'), T('The other rook checks on the next line. The king has to step back.'), T('Now the first rook checks one line further. The same thing again.'), T('And again: every check takes one more line away.'), T('The last line. Checkmate: one rook gives it, the other holds the line behind.')] },
  { id: 'bb', group: 'mate', title: T('Extra: checkmate with two bishops'), fen: '8/8/8/3k4/8/8/8/2B1KB2 w - - 0 1', limit: 35, tip: T('Side by side, the bishops build a wall that the king cannot cross. Bring your own king up, push the wall forward, and finish in a corner.') },
  { id: 'upq', group: 'convert', bot: 10, title: T('A queen up'), fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', limit: 60, tip: T('They have no queen. Develop, castle, and offer a trade whenever you can: every piece that leaves the board makes your queen stronger.') },
  { id: 'upr', group: 'convert', bot: 10, title: T('A rook up'), fen: '1nbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQk - 0 1', limit: 70, tip: T('They are missing a rook. Keep your pieces defended, trade the active ones of theirs, and open a file for your extra rook.') },
  { id: 'upn', group: 'convert', bot: 10, title: T('A knight up'), fen: 'r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', limit: 80, tip: T('One extra knight is enough to win, but only if you give nothing back. Safety first on every move, then trade.') },
  { id: 'uppp', group: 'convert', bot: 10, title: T('A knight up, only pawns left'), fen: '4k3/pp3ppp/8/8/8/2N5/PP3PPP/4K3 w - - 0 1', limit: 70, tip: T('Do not hurry. Bring the king to the middle, attack a pawn with the knight and the king together, and make a new queen.') },
  { id: 'kp1', group: 'endgame', title: T('King and pawn: the king leads'), fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', limit: 30, tip: T('Your king is already in front of the pawn, which is where it belongs. Step to the side to clear the way, and push the pawn only onto squares your king controls.') },
  { id: 'kp2', group: 'endgame', title: T('King and pawn: take the opposition'), fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1', limit: 45, tip: T('When the kings face each other with one square between them, whoever must move has to give way. Here it is your move, so you would have to give way, but you have a spare move: push the pawn one square and it is their turn instead.') },
  { id: 'pp', group: 'endgame', title: T('Two pawns side by side'), fen: '8/8/8/8/1PPk4/8/8/1K6 w - - 0 1', limit: 55, tip: T('Side by side, the pawns look after each other: when their king attacks one, push it and the other guards it. If the king takes the back one, the front one runs. Bring your own king up before you push further.') },
  { id: 'break', group: 'endgame', title: T('Three against three: break through'), fen: '8/ppp5/8/PPP5/6k1/8/8/6K1 w - - 0 1', limit: 30, tip: T('The kings are too far away. Push the middle pawn first. If the a-pawn takes, push your c-pawn. If the c-pawn takes, push your a-pawn. Do not take back.') },
  { id: 'outside', group: 'endgame', title: T('The pawn far away'), fen: '8/6pp/4k3/8/P3K3/8/6PP/8 w - - 0 1', limit: 45, tip: T('Your pawn on the edge pulls their king away. While he goes to catch it, your king walks to the other side and takes his pawns.') },
  { id: 'q7', group: 'endgame', title: T('Queen against a pawn one step from the end'), fen: 'Q7/8/8/4K3/8/8/1pk5/8 w - - 0 1', limit: 35, tip: T('Give checks until their king has to stand in front of his own pawn. That gives you one free move: bring your king closer. Then start again. This works against a b-, d-, e- or g-pawn. Against an a-, c-, f- or h-pawn it is often a draw.') },
  { id: 'lucena', group: 'endgame', title: T('Rook ending: build the bridge'), fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', limit: 45, tip: T('Your king stands in front of your own pawn and cannot get out. First give a check, so that their king moves one file away. Put your rook on the fourth rank. Then walk out: when the checks come, your rook steps in between.') },
];

export const STAGES = [
  {
    id: 1, title: T('Safety'), bots: [250, 700], guard: true,
    goal: T('Stop giving pieces away, and take what is free.'),
    why: T('Beginner games are mostly decided by a hung piece, a missed free capture or a missed mate. Fix those three and you beat most casual players without any opening theory.'),
    habit: T('Before every move: what did their last move attack? Is the square I am moving to safe?'),
  },
  {
    id: 2, title: T('Tactics'), bots: [700, 1000], guard: true,
    goal: T('See forks, pins, skewers and discovered attacks, yours and theirs.'),
    why: T('Once pieces stop hanging by themselves, games are won by one move that makes two threats.'),
    habit: T('Before every move: their checks, their captures, their threats. Then yours.'),
  },
  {
    id: 3, title: T('Mates and converting'), bots: [1000, 1150], guard: false,
    goal: T('Finish games: the basic checkmates, and winning positions you are already winning.'),
    why: T('Players at this level win only about two in three of their clearly winning positions. Converting is a skill of its own.'),
    habit: T('When ahead: trade pieces, keep your king safe, stop their one threat, then push.'),
  },
  {
    id: 4, title: T('Opening habits'), bots: [1150, 1300], guard: false,
    goal: T('Develop every piece, castle early, and survive the common traps.'),
    why: T('You do not need theory yet, only habits that get you a playable middlegame every time.'),
    habit: T('Centre pawn, knights, bishops, castle. No second move with a piece until the others are out.'),
  },
  {
    id: 5, title: T('Calculation and endgames'), bots: [1300, 1600], guard: false,
    goal: T('Look two or three moves ahead, and win simple endgames.'),
    why: T('This is the last step before playing people: fewer than one blunder a game against a steady opponent.'),
    habit: T('For every forcing move, see their best reply before you play it.'),
  },
];

/* ---------- numbers from recent games ---------- */

const pct = (x) => `${Math.round(x * 100)}%`;
const sum = (list, f) => list.reduce((a, g) => a + (f(g) || 0), 0);

export function metrics(games) {
  const real = games.filter((g) => g.kind === 'game' && (g.plies >= 16 || g.mate)).slice(-WINDOW);
  const n = real.length;
  const tagTotal = (tags) => sum(real, (g) => tags.reduce((a, t) => a + ((g.tags && g.tags[t]) || 0), 0));
  const offered = sum(real, (g) => g.freeOffered); const taken = sum(real, (g) => g.freeTaken);
  const m1o = sum(real, (g) => g.mate1Offered); const m1t = sum(real, (g) => g.mate1Taken);
  const winning = real.filter((g) => g.peakWin >= 90);
  const vs = (elo) => {
    const set = real.filter((g) => g.bot >= elo);
    return { n: set.length, score: set.length ? sum(set, (g) => (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0)) / set.length : 0 };
  };
  const opened = real.filter((g) => g.habitsClean !== null && g.habitsClean !== undefined);
  return {
    n,
    giveaways: n ? tagTotal(GIVEAWAYS) / n : 0,
    tacticsMissed: n ? tagTotal(['missed_tactic', 'allowed_fork', 'allowed_tactic']) / n : 0,
    blunders: n ? sum(real, (g) => g.blunders) / n : 0,
    hints: n ? sum(real, (g) => g.hints) / n : 0,
    freeOffered: offered, freeRate: offered ? taken / offered : 0,
    mate1Offered: m1o, mate1Rate: m1o ? m1t / m1o : 0,
    winningCount: winning.length, conversion: winning.length ? winning.filter((g) => g.result === 'win').length / winning.length : 0,
    stalemates: real.filter((g) => g.stalemate).length,
    openings: opened.length, cleanOpenings: opened.length ? opened.filter((g) => g.habitsClean).length / opened.length : 0,
    earlyMates: real.filter((g) => g.earlyMateLoss).length,
    vs,
  };
}

/* ---------- gates ---------- */

function gate(label, now, target, ok, enough = true, note = '') {
  return { label, now: enough ? now : T('not enough games yet'), target, ok: enough && ok, note };
}

function puzzleGate(profile, stageId, label, target, need) {
  const a = puzzleAccuracy(profile, stageId);
  if (!a.pool) return [];
  const enough = a.tried >= Math.min(need, a.pool);
  return [{ label, now: enough ? pct(a.rate) : T`${a.tried} of ${Math.min(need, a.pool)} tried`, target: T`${Math.round(target * 100)}% or more`, ok: enough && a.rate >= target, note: '' }];
}

const BASIC = ['kp1', 'kp2', 'pp']; // the endings a stage asks for; the others are extra
export function gatesFor(stageId, data) {
  const m = metrics(data.games.list);
  const reviews = data.profile.reviews || { seen: 0, right: 0 };
  const drills = data.profile.drills || {};
  switch (stageId) {
    case 1: return [
      gate(T('Pieces given away per game'), m.giveaways.toFixed(1), T`${0.5} or fewer`, m.giveaways <= 0.5, m.n >= 5),
      gate(T('Free pieces taken'), pct(m.freeRate), T`${90}% or more`, m.freeRate >= 0.9, m.freeOffered >= 5),
      gate(T('Mate in one played when available'), pct(m.mate1Rate), T`${95}% or more`, m.mate1Rate >= 0.95, m.mate1Offered >= 3 || m.n >= WINDOW, m.mate1Offered ? '' : T('no chances yet')),
      ...puzzleGate(data.profile, 1, T('Safety puzzles solved first try'), 0.8, 15),
    ];
    case 2: return [
      gate(T('Tactics missed or allowed per game'), m.tacticsMissed.toFixed(1), T`${0.5} or fewer`, m.tacticsMissed <= 0.5, m.n >= 5),
      gate(T('Score against bots rated 850 and up'), pct(m.vs(850).score), T`${60}% or more`, m.vs(850).score >= 0.6, m.vs(850).n >= 5),
      gate(T('Your own mistakes solved on review'), pct(reviews.seen ? reviews.right / reviews.seen : 0), T`${80}% or more`, reviews.seen > 0 && reviews.right / reviews.seen >= 0.8, reviews.seen >= 10),
      ...puzzleGate(data.profile, 2, T('Tactics puzzles solved first try'), 0.8, 12),
    ];
    case 3: {
      const mates = DRILLS.filter((d) => ['kq', 'kr', 'rr'].includes(d.id)); // two bishops are an extra
      const passed = mates.filter((d) => (drills[d.id] || 0) >= 2).length;
      const won = ['upq', 'upr'].filter((id) => (drills[id] || 0) >= 1).length;
      return [
        gate(T('Checkmate drills passed twice each'), `${passed} / ${mates.length}`, `${mates.length} / ${mates.length}`, passed === mates.length),
        gate(T('Won a game a queen up, and one a rook up'), `${won} / 2`, '2 / 2', won === 2),
        gate(T('Winning positions converted'), pct(m.conversion), T`${85}% or more`, m.conversion >= 0.85, m.winningCount >= 5),
        gate(T('Stalemates in the last 10 games'), String(m.stalemates), T('none'), m.stalemates === 0, m.n >= 5),
        ...puzzleGate(data.profile, 3, T('Mate-in-two puzzles solved first try'), 0.7, 6),
      ];
    }
    case 4: return [
      gate(T('Clean openings'), pct(m.cleanOpenings), T`${80}% or more`, m.cleanOpenings >= 0.8, m.openings >= 5, T('three minor pieces out by move 10, castled by move 12, no early queen trips')),
      gate(T('Losses to an early checkmate'), String(m.earlyMates), T('none'), m.earlyMates === 0, m.n >= 5),
      gate(T('Score against bots rated 1150 and up'), pct(m.vs(1150).score), T`${50}% or more`, m.vs(1150).score >= 0.5, m.vs(1150).n >= 5),
    ];
    default: return [
      gate(T('Basic endgame drills passed'), T`${BASIC.filter((id) => (drills[id] || 0) >= 1).length} of ${BASIC.length}`, T('all'), BASIC.every((id) => (drills[id] || 0) >= 1)),
      gate(T('Score against bots rated 1450 and up'), pct(m.vs(1450).score), T`${55}% or more`, m.vs(1450).score >= 0.55, m.vs(1450).n >= 8),
      gate(T('Blunders per game'), m.blunders.toFixed(1), T`${1} or fewer`, m.blunders <= 1, m.n >= 8),
      gate(T('Winning positions converted'), pct(m.conversion), T`${80}% or more`, m.conversion >= 0.8, m.winningCount >= 5),
    ];
  }
}

// Moves the learner to the next stage when every gate is met. Returns the new stage or null.
export function maybeAdvance(data) {
  const stage = data.profile.stage || 1;
  if (stage > STAGES.length) return null;
  if (!gatesFor(stage, data).every((g) => g.ok)) return null;
  data.profile.stage = stage + 1;
  return data.profile.stage;
}

/* ---------- which bot next ---------- */

export function adaptBot(profile, games) {
  const idx = Math.min(Math.max(profile.bot ?? 0, 0), BOTS.length - 1);
  const here = games.filter((g) => g.kind === 'game' && g.bot === BOTS[idx].elo && (g.plies >= 16 || g.mate)).slice(-WINDOW);
  const pts = (g) => (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0);
  const last3 = here.slice(-3);
  const score = here.length ? sum(here, pts) / here.length : 0.5;
  if ((last3.length === 3 && last3.every((g) => g.result === 'win')) || (here.length >= 6 && score >= 0.65)) {
    if (idx < BOTS.length - 1) return { index: idx + 1, reason: T`You are beating ${BOTS[idx].name} comfortably, so the next opponent is stronger.` };
  }
  if ((last3.length === 3 && last3.every((g) => g.result === 'loss')) || (here.length >= 6 && score <= 0.35)) {
    if (idx > 0) return { index: idx - 1, reason: T`${BOTS[idx].name} is winning too often right now. Step down, fix the leak, come back.` };
  }
  return { index: idx, reason: '' };
}

/* ---------- the habit to work on ---------- */

export function focus(games) {
  const recent = games.filter((g) => g.kind === 'game' || g.kind === 'import').slice(-5); // his real games count most of all
  const totals = {};
  for (const g of recent) for (const [t, c] of Object.entries(g.tags || {})) totals[t] = (totals[t] || 0) + c;
  const top = Object.entries(totals).filter(([t]) => t !== 'other').sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  return { tag: top[0], count: top[1], games: recent.length, label: TAG_LABEL[top[0]], rule: RULES[top[0]] };
}

/* ---------- spaced repetition of your own mistakes ---------- */

const STEPS = [1, 3, 7, 16, 35]; // days

export function newCard(m, now = Date.now()) {
  return { id: `${now}-${Math.random().toString(36).slice(2, 8)}`, fen: m.fen, played: m.played, best: m.best, bestSan: m.bestSan, tag: m.tag, made: now, due: now + DAY, step: -1, seen: 0, right: 0 };
}

export function schedule(card, correct, now = Date.now()) {
  card.seen += 1;
  if (correct) {
    card.right += 1;
    card.step = Math.min(card.step + 1, STEPS.length - 1);
    card.due = now + STEPS[card.step] * DAY;
  } else {
    card.step = -1;
    card.due = now + 10 * 60000;
  }
  return card;
}

export const dueCards = (deck, now = Date.now()) => deck.filter((c) => c.due <= now).sort((a, b) => a.due - b.due);

export function addCards(deck, cards, cap = 150) {
  for (const c of cards) if (!deck.some((d) => d.fen === c.fen)) deck.push(c);
  while (deck.length > cap) {
    const mastered = deck.reduce((best, c, i) => (c.step > (best.step ?? -2) ? { step: c.step, i } : best), {});
    deck.splice(mastered.i ?? 0, 1);
  }
  return deck;
}

/* ---------- puzzles ---------- */

// profile.puzzles maps a puzzle id to [times tried, times solved first try].
export function puzzleAccuracy(profile, stageId) {
  const tally = profile.puzzles || {};
  const pool = PUZZLES.filter((p) => THEMES[p.theme].stage === stageId);
  let tried = 0; let seen = 0; let right = 0;
  for (const p of pool) { const t = tally[p.id]; if (t) { tried += 1; seen += t[0]; right += t[1]; } }
  return { pool: pool.length, tried, rate: seen ? right / seen : 0 };
}

export function themeProgress(profile, theme) {
  const tally = profile.puzzles || {};
  const pool = PUZZLES.filter((p) => p.theme === theme);
  let seen = 0; let right = 0; let solved = 0;
  for (const p of pool) { const t = tally[p.id]; if (t) { seen += t[0]; right += t[1]; if (t[1] > 0) solved += 1; } }
  return { total: pool.length, solved, rate: seen ? right / seen : null };
}

// Unseen puzzles first, then ones never solved, then the ones solved least reliably.
export function pickPuzzles(profile, { stage, theme, themes, exclude, n = DAILY_PUZZLES } = {}, rnd = Math.random) {
  const tally = profile.puzzles || {};
  const all = theme ? PUZZLES.filter((p) => p.theme === theme)
    : themes ? PUZZLES.filter((p) => themes.includes(p.theme))
      : stage && stage <= 3 ? PUZZLES.filter((p) => THEMES[p.theme].stage === stage)
        : PUZZLES.slice();
  const pool = exclude ? all.filter((p) => !exclude.has(p.id)) : all;
  // Unseen puzzles come easiest first (r is the puzzle's difficulty rating), with a little shuffle.
  // One seen today goes to the back of the queue: solved again from memory the same day, it proves nothing.
  const day = today(profile).d;
  const rank = (p) => { const t = tally[p.id]; return (!t ? Math.min(0.6, Math.max(0, ((p.r || 900) - 500) / 1500)) : t[1] === 0 ? 1 : 2 + t[1] / t[0]) + (t && t[2] === day ? 10 : 0); };
  return pool.map((p) => ({ p, k: rank(p) + rnd() * (tally[p.id] ? 0.5 : 0.12) })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.p);
}

// Was this puzzle already put in front of him today?
export function seenToday(profile, id) {
  const t = (profile.puzzles || {})[id];
  return Boolean(t && t[2] === today(profile).d);
}

export function today(profile, now = new Date()) {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (!profile.today || profile.today.d !== d) profile.today = { d, puzzles: 0 };
  return profile.today;
}
