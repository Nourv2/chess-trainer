import { t as T } from './i18n.js';
import { FILL, OPENINGS } from './repertoire.js';
// The course: one thing at a time. Each step teaches a single fundamental and has to be solid before
// the next one opens. Full games come only after the last step.
//
// Also here: the three openings the course teaches, and the library of every major opening (its text is in repertoire.js).

/* ================= the three openings ================= */

// side: the colour the learner plays. moves: the line in SAN. notes: the reason for each move, keyed by the
// move's place in the line (0 is White's first move). Notes on the learner's own moves are what he has to
// know; notes on the opponent's moves say what their move does.
export const REPERTOIRE = [
  {
    id: 'italian', side: 'w', name: T('The Italian Game'), short: T('Italian Game'),
    why: T('Your opening as White. Three moves bring out a knight and a bishop, aim at their weakest square, f7, and leave you ready to castle. Every move follows the same three rules: take the centre, develop a new piece, castle.'),
    lines: [
      {
        id: 'piano', title: T('The main line'), moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
        notes: [
          T('Put a pawn in the centre. It also opens the way for your bishop and your queen.'),
          T('They take their share of the centre.'),
          T('Bring a knight out and attack their e-pawn: a developing move and a threat in one.'),
          T('They defend the pawn with a developing move.'),
          T('The bishop goes to its best square. It looks straight at f7, which only their king guards.'),
          T('They copy you: their bishop looks at f2.'),
          T('Get ready to push the d-pawn two squares later, and keep their knight out of b4 and d4.'),
          T('They develop and attack your e-pawn.'),
          T('Guard the e-pawn with a pawn. This also opens the way for your other bishop. Nothing of yours is loose.'),
          T('They support their e-pawn and open their bishop.'),
          T('Castle. Your king is safe behind three pawns and your rook comes towards the centre.'),
          T('They castle too. Both sides are developed: the opening is over and the game begins.'),
        ],
      },
      {
        id: 'two-knights', title: T('They bring the other knight out first'), moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 c3 O-O',
        notes: [
          T('Put a pawn in the centre.'),
          T('They take their share of the centre.'),
          T('Bring a knight out and attack their e-pawn.'),
          T('They defend the pawn with a developing move.'),
          T('The bishop goes to its best square, looking at f7.'),
          T('This time their knight comes out first, and it attacks your e-pawn.'),
          T('Your e-pawn is attacked: guard it with a pawn. Calm and safe, and it opens your other bishop.'),
          T('They bring the bishop out.'),
          T('Castle. King safe, rook in play.'),
          T('They support their e-pawn.'),
          T('The same plan as in the main line: get ready to push the d-pawn.'),
          T('They castle. You have reached the same kind of position by a different road.'),
        ],
      },
      {
        id: 'shilling', title: T('A trap they may set'), moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4 O-O',
        notes: [
          T('Put a pawn in the centre.'),
          T('They take their share of the centre.'),
          T('Bring a knight out and attack their e-pawn.'),
          T('They defend the pawn with a developing move.'),
          T('The bishop goes to its best square, looking at f7.'),
          T('They move the same knight a second time and leave the e-pawn unguarded. It is bait.'),
          T('Do not take the e-pawn: their queen would jump to g5 and attack your knight and your g-pawn at once. Take the knight instead.'),
          T('They take back with the pawn.'),
          T('Castle. Your bishop is out and your king is safe; they have nothing developed. That is how you punish a trap: by not falling for it.'),
        ],
      },
    ],
  },
  {
    id: 'e5', side: 'b', name: T('As Black against the king\'s pawn'), short: T('King\'s pawn defence'),
    why: T('Your answer when White opens with the e-pawn. You put your own pawn in the centre and develop exactly as White does. It also teaches you to stop the early queen attack that casual players love.'),
    lines: [
      {
        id: 'italian', title: T('Against the Italian Game'), moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
        notes: [
          T('White puts a pawn in the centre.'),
          T('Take your share of the centre. It opens your bishop and queen as well.'),
          T('Their knight attacks your e-pawn.'),
          T('Defend the pawn with a developing move.'),
          T('Their bishop looks at f7, the square only your king guards.'),
          T('Bring your bishop to its most active square. It looks at f2 in return.'),
          T('They get ready to push the d-pawn.'),
          T('Develop the knight and attack their e-pawn.'),
          T('They guard the e-pawn.'),
          T('Support your e-pawn and open your other bishop.'),
          T('They castle.'),
          T('Castle. Everything is developed and nothing is loose.'),
        ],
      },
      {
        id: 'queen', title: T('Against the early queen'), moves: 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Ne2 Bg7',
        notes: [
          T('White puts a pawn in the centre.'),
          T('Take your share of the centre.'),
          T('The queen comes out at once. She attacks your e-pawn.'),
          T('Defend the e-pawn with the knight. Not the g-pawn yet: the queen would take on e5 with check and then win your rook.'),
          T('Now queen and bishop both aim at f7: they threaten checkmate there next move.'),
          T('Block the queen\'s path with the pawn. It stops the mate and attacks her, so she has to move again.'),
          T('She threatens checkmate on f7 again, from the other side.'),
          T('Block with the knight: it is a developing move, and it ends the trick for good.'),
          T('They finally develop a piece.'),
          T('Put the bishop on the long diagonal. Their queen has moved twice and has nothing to show for it; you have three pieces out.'),
        ],
      },
      {
        id: 'spanish', title: T('Against the bishop that attacks your knight'), moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6',
        notes: [
          T('White puts a pawn in the centre.'),
          T('Take your share of the centre.'),
          T('Their knight attacks your e-pawn.'),
          T('Defend the pawn with a developing move.'),
          T('The bishop attacks the knight that guards your e-pawn. This is the Ruy Lopez.'),
          T('Ask the bishop what it wants. If it takes the knight, you take back with the d-pawn, and if they then grab your e-pawn your queen wins a pawn back.'),
          T('The bishop steps back and keeps an eye on the knight.'),
          T('Develop and attack their e-pawn.'),
          T('They castle and leave their e-pawn to be taken. Leave it: taking it opens the e-file for their rook against your king.'),
          T('Develop the bishop one square. It shields your king and you are ready to castle.'),
          T('The rook now guards their e-pawn, so the threat to take your knight and then your e-pawn is real.'),
          T('Chase the bishop away from your knight before that happens.'),
          T('The bishop goes to the diagonal that looks at f7.'),
          T('Support your e-pawn. Next you castle, with a solid position.'),
        ],
      },
    ],
  },
  {
    id: 'qgd', side: 'b', name: T('As Black against the queen\'s pawn'), short: T('Queen\'s pawn defence'),
    why: T('Your answer when White opens with the d-pawn. You hold the centre with pawns on d5 and e6, develop behind them and castle early. It is solid: White gets no quick attack, and none of your pieces is ever loose.'),
    lines: [
      {
        id: 'gambit', title: T('Against the Queen\'s Gambit'), moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7',
        notes: [
          T('White puts the queen\'s pawn in the centre.'),
          T('Meet it with your own pawn in the centre.'),
          T('They offer a pawn to pull yours away from the centre. This is the Queen\'s Gambit.'),
          T('Do not take it. Support your centre pawn with the e-pawn instead; this also opens your bishop.'),
          T('They add an attacker to your d-pawn.'),
          T('Develop the knight and add a defender to the d-pawn.'),
          T('Their bishop pins your knight: if the knight moves, the bishop takes your queen.'),
          T('Put the bishop between them. The pin is broken and you are ready to castle.'),
          T('They open the way for their other bishop.'),
          T('Castle. Your king is safe before anything can happen in the centre.'),
          T('They develop the knight.'),
          T('Bring the last knight out behind your pawns. It backs up the other knight, so the pin can never hurt.'),
        ],
      },
      {
        id: 'london', title: T('Against the London System'), moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O Bd3 c5',
        notes: [
          T('White puts the queen\'s pawn in the centre.'),
          T('Meet it with your own pawn in the centre.'),
          T('The bishop comes out before the pawns close it in. This is the London System.'),
          T('Develop the knight towards the centre.'),
          T('They support their d-pawn.'),
          T('Open the way for your bishop.'),
          T('They develop the knight.'),
          T('Offer to trade their best piece. If they take, you take back and lose nothing.'),
          T('They step back so that a trade would open the h-file for their rook.'),
          T('Castle. Leave the bishops alone: there is no need to take.'),
          T('They develop the other bishop.'),
          T('Hit their centre from the side with the c-pawn. This is how you fight for space against a solid set-up.'),
        ],
      },
    ],
  },
];

export const lineMoves = (line) => line.moves.split(' ');

/* ================= the library: every major opening ================= */

// The three openings of the course are in the library too, with more lines: those extra lines are marked, so the
// course still asks only for its own. The moves two lines share take their notes from the first line that has them.
const KIND = { piano: 'main', shilling: 'trap', gambit: 'main' };
export const LIBRARY = OPENINGS.map((o) => {
  const base = REPERTOIRE.find((x) => x.id === o.id);
  const own = base ? base.lines.map((l, i) => ({ ...l, start: 0, kind: KIND[l.id] || (i ? 'reply' : 'main') })) : [];
  const more = o.lines.map((l) => ({ id: base && own.some((x) => x.id === l.id) ? `${l.id}-2` : l.id, kind: l.kind, title: l.title, moves: l.moves, start: l.start, extra: Boolean(base), notes: [...Array(l.start).fill(''), ...l.own] }));
  return { ...o, name: base ? base.name : o.title, short: base ? base.short : o.title, why: o.why || base.why, lines: [...own, ...more] };
});
{
  const known = { ...FILL };
  const at = (o, l, i) => `${o.side}|${lineMoves(l).slice(0, i + 1).join(' ')}`;
  for (const o of LIBRARY) for (const l of o.lines) l.notes.forEach((n, i) => { const k = at(o, l, i); if (n && !known[k]) known[k] = n; });
  for (const o of LIBRARY) for (const l of o.lines) l.notes = l.notes.map((n, i) => n || known[at(o, l, i)] || '');
}
export const opening = (id) => LIBRARY.find((o) => o.id === id) || null;
export const courseLines = (op) => op.lines.filter((l) => !l.extra);
export const GROUPS = ['w', 'e4', 'd4', 'other'];

// What the learner has chosen. mode: 'one' (master one), 'few' (one for each situation) or 'all' (a bit of everything).
export function choice(profile) {
  const c = profile.openings || (profile.openings = {});
  c.mode = c.mode || null; c.picks = (c.picks || []).filter(opening);
  return c;
}

export function togglePick(profile, id) {
  const c = choice(profile); const op = opening(id);
  if (c.picks.includes(id)) { c.picks = c.picks.filter((x) => x !== id); return false; }
  // One opening to master replaces the last one; otherwise a new choice replaces the one for the same situation.
  c.picks = c.mode === 'one' ? [id] : [...c.picks.filter((x) => opening(x).group !== op.group), id];
  return true;
}

export const SURPRISE_ROUND = 5; export const SURPRISE_NEED = 4;

// The stages of one opening, in the order the coach takes them: plan, main line, two replies, strange moves, the rest, games.
export function stagesOf(op, profile) {
  const c = state(profile); const got = c.openings[op.id] || {};
  const lines = [...op.lines.filter((l) => l.kind === 'main'), ...op.lines.filter((l) => l.kind === 'reply'), ...op.lines.filter((l) => l.kind === 'trap')];
  const line = (l) => ({ type: 'line', line: l, done: Boolean(got[l.id]) });
  return [
    { type: 'plan', done: Boolean((c.planSeen || {})[op.id]) || lines.some((l) => got[l.id]) },
    ...lines.slice(0, 3).map(line),
    { type: 'surprise', done: ((c.surprise || {})[op.id] || 0) >= SURPRISE_NEED },
    ...lines.slice(3).map(line),
    { type: 'game', done: (c.minis[op.id] || 0) >= MINI_NEED },
    { type: 'deep', done: Boolean((c.deep || {})[op.id]) },
  ];
}

export function progress(op, profile) {
  const s = stagesOf(op, profile); const done = s.filter((x) => x.done).length;
  return { done, all: s.length, part: done / s.length, next: s.find((x) => !x.done) || null };
}

// The next piece of opening work for the way he chose to learn: { op, stage } or null.
export function nextOpening(profile) {
  const c = choice(profile);
  if (c.mode === 'all') {
    // A tour: the plan and the main line of each, easiest first, White and Black in turn.
    const order = LIBRARY.slice().sort((a, b) => a.level - b.level);
    const w = order.filter((o) => o.side === 'w'); const b = order.filter((o) => o.side === 'b'); const mixed = [];
    for (let i = 0; i < Math.max(w.length, b.length); i++) { if (w[i]) mixed.push(w[i]); if (b[i]) mixed.push(b[i]); }
    for (const op of mixed) { const x = stagesOf(op, profile).slice(0, 2).find((y) => !y.done); if (x) return { op, stage: x }; }
  }
  // Several go-to openings move forward together: the one that is furthest behind comes first.
  const open = c.picks.map(opening).map((op) => ({ op, ...progress(op, profile) })).filter((x) => x.next).sort((a, b) => a.part - b.part);
  return open.length ? { op: open[0].op, stage: open[0].next } : null;
}

// Where a finished game left the openings we have: the opening it followed longest, and who left it, with what.
export function trace(sans, side, prefer = []) {
  let best = null;
  for (const op of LIBRARY) {
    if (op.side !== side) continue;
    let n = 0;
    for (const l of op.lines) { const m = lineMoves(l); let i = 0; while (i < m.length && i < sans.length && m[i] === sans[i]) i++; n = Math.max(n, i); }
    const mine = prefer.includes(op.id);
    if (n >= 2 && (!best || n > best.n || (n === best.n && mine && !best.mine))) best = { op, n, mine };
  }
  if (!best) return null;
  const next = bookChoices(best.op, sans.slice(0, best.n));
  const his = (best.n % 2 === 0) === (side === 'w');
  return { op: best.op, ply: best.n, left: sans.length > best.n && next.length ? (his ? 'you' : 'them') : null, played: sans[best.n] || null, book: next };
}

// The move the book plays next, for whoever is to move, given the moves so far. Several lines can agree on
// the start; one of the continuations is picked. Returns a SAN move or null when the game has left the book.
export function bookMove(op, sans, rnd = Math.random) {
  const next = [];
  for (const line of op.lines) {
    const m = lineMoves(line);
    if (sans.length < m.length && sans.every((s, i) => s === m[i])) next.push(m[sans.length]);
  }
  return next.length ? next[Math.floor(rnd() * next.length)] : null;
}

// The book moves available to the side to move, with the reason for each.
export function bookChoices(op, sans) {
  const out = [];
  for (const line of op.lines) {
    const m = lineMoves(line);
    if (sans.length < m.length && sans.every((s, i) => s === m[i]) && !out.some((x) => x.san === m[sans.length])) out.push({ san: m[sans.length], note: line.notes[sans.length], line });
  }
  return out;
}

/* ================= the steps ================= */

// type: theme (a lesson and puzzles on one idea), mini (a short game with one goal), drill (a set position
// to win), opening (a set of lines to learn). ref: the id of that idea, game, drill or opening.
export const STEPS = [
  { id: 'free', part: T('Safety'), type: 'theme', ref: 'free', title: T('Take the free piece'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'save', part: T('Safety'), type: 'theme', ref: 'save', title: T('Save a piece in danger'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'count', part: T('Safety'), type: 'theme', ref: 'count', title: T('Count before you capture'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'safe10', part: T('Safety'), type: 'mini', ref: 'safe', title: T('Ten safe moves in a row'), goal: T('Twice, play ten moves without leaving anything to be taken.') },
  { id: 'mate1', part: T('Checkmate'), type: 'theme', ref: 'mate1', title: T('Checkmate in one move'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'defend', part: T('Checkmate'), type: 'theme', ref: 'defend', title: T('Stop their checkmate'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'rr', part: T('Checkmate'), type: 'drill', ref: 'rr', title: T('Checkmate with two rooks'), goal: T('Deliver the checkmate once within the move limit.') },
  { id: 'kq', part: T('Checkmate'), type: 'drill', ref: 'kq', title: T('Checkmate with king and queen'), goal: T('Deliver the checkmate once within the move limit.') },
  { id: 'italian', part: T('Openings'), type: 'opening', ref: 'italian', title: T('As White: the Italian Game'), goal: T('Play each line from memory without a slip.') },
  { id: 'italian10', part: T('Openings'), type: 'mini', ref: 'italian', title: T('The Italian Game against an opponent'), goal: T('Twice, reach move ten developed, castled and with nothing lost.') },
  { id: 'e5', part: T('Openings'), type: 'opening', ref: 'e5', title: T('As Black against the king\'s pawn'), goal: T('Play each line from memory without a slip.') },
  { id: 'e510', part: T('Openings'), type: 'mini', ref: 'e5', title: T('The king\'s pawn defence against an opponent'), goal: T('Twice, reach move ten developed, castled and with nothing lost.') },
  { id: 'qgd', part: T('Openings'), type: 'opening', ref: 'qgd', title: T('As Black against the queen\'s pawn'), goal: T('Play each line from memory without a slip.') },
  { id: 'qgd10', part: T('Openings'), type: 'mini', ref: 'qgd', title: T('The queen\'s pawn defence against an opponent'), goal: T('Twice, reach move ten developed, castled and with nothing lost.') },
  { id: 'fork', part: T('Tactics'), type: 'theme', ref: 'fork', title: T('Forks'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'pin', part: T('Tactics'), type: 'theme', ref: 'pin', title: T('Pins and skewers'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'discovered', part: T('Tactics'), type: 'theme', ref: 'discovered', title: T('Discovered attacks'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'mate2', part: T('Tactics'), type: 'theme', ref: 'mate2', title: T('Checkmate in two moves'), goal: T('Solve 8 of your last 10 first try.') },
  { id: 'upq', part: T('Winning'), type: 'drill', ref: 'upq', title: T('Win a game a queen up'), goal: T('Win once within the move limit.') },
  { id: 'kp1', part: T('Winning'), type: 'drill', ref: 'kp1', title: T('King and pawn against king'), goal: T('Win once within the move limit.') },
];

export const THEME_NEED = 8;   // right first time, out of the last...
export const THEME_SPAN = 10;
export const MINI_NEED = 2;    // clean runs of a short game

// profile.course: { recent: { theme: [1, 0, ...] }, openings: { id: { lineId: cleanRuns } }, minis: { id: cleanRuns }, skip: { stepId: true },
//   passed: { stepId: time }, review: { theme: { n, due } }, lineSeen: { 'op/line': time }, warm: { d, puzzles, line } }
export function state(profile) {
  const c = profile.course || (profile.course = {});
  c.recent = c.recent || {}; c.openings = c.openings || {}; c.minis = c.minis || {}; c.skip = c.skip || {};
  c.passed = c.passed || {}; c.review = c.review || {}; c.lineSeen = c.lineSeen || {};
  // Step 2 got a new set of positions and a fairer judge: results on the old set no longer say anything,
  // so a step that was not passed on them starts again from nothing. Done once.
  if (!c.saveSet) { c.saveSet = 2; if (!c.passed.save && !c.skip.save) delete c.recent.save; }
  return c;
}

// How many first-try solves in a row, from here, would pass a puzzle step (0: already there).
export function toPass(recent = []) {
  let r = recent.slice(-THEME_SPAN);
  for (let k = 0; k < THEME_SPAN; k++) {
    if (r.length >= THEME_NEED && r.reduce((a, b) => a + b, 0) >= THEME_NEED) return k;
    r = [...r, 1].slice(-THEME_SPAN);
  }
  return THEME_SPAN;
}

export function recordTheme(profile, theme, firstTry) {
  const c = state(profile);
  c.recent[theme] = [...(c.recent[theme] || []), firstTry ? 1 : 0].slice(-THEME_SPAN);
}

export function recordLine(profile, opId, lineId) {
  const c = state(profile);
  const o = c.openings[opId] || (c.openings[opId] = {});
  o[lineId] = (o[lineId] || 0) + 1;
  c.lineSeen[`${opId}/${lineId}`] = Date.now();
}

export function recordMini(profile, id) {
  const c = state(profile);
  c.minis[id] = (c.minis[id] || 0) + 1;
}

// Where a step stands: { done, text } with the text a short count for the plan page. A step that has been
// passed stays passed: the daily warm-up, not the course, is what keeps it alive from then on.
export function standing(step, profile) {
  const c = state(profile);
  const now = measured(step, profile);
  if (now.done && !c.passed[step.id] && !c.skip[step.id] && !replaced(step, profile)) {
    c.passed[step.id] = Date.now();
    // a freshly passed idea first comes back in tomorrow's warm-up, not straight away
    if (step.type === 'theme' && !c.review[step.ref]) c.review[step.ref] = { n: 0, due: Date.now() + GAPS[0] * DAY - DAY / 2 };
  }
  return { done: now.done || Boolean(c.passed[step.id]), text: now.text, more: now.more || 0 };
}

// With his own opening chosen for a situation, the course no longer asks for its default one.
export function replaced(step, profile) {
  const op = opening(step.ref);
  if (!op) return false;
  const c = choice(profile);
  return !c.picks.includes(op.id) && c.picks.some((id) => opening(id).group === op.group);
}

function measured(step, profile) {
  const c = state(profile);
  if (c.skip[step.id]) return { done: true, text: T('skipped') };
  if (step.type === 'theme') {
    const r = c.recent[step.ref] || [];
    const right = r.reduce((a, b) => a + b, 0);
    return { done: r.length >= THEME_NEED && right >= THEME_NEED, text: r.length ? T`${right} of your last ${r.length} first try` : T('not started'), more: toPass(r) };
  }
  if (step.type === 'drill') {
    const n = (profile.drills || {})[step.ref] || 0;
    return { done: n > 0, text: n ? T('passed') : T('not passed yet') };
  }
  if (step.type === 'opening') {
    const op = opening(step.ref);
    const got = c.openings[step.ref] || {};
    const lines = courseLines(op);
    const clean = lines.filter((l) => got[l.id]).length;
    if (clean < lines.length && replaced(step, profile)) return { done: true, text: T('you chose another opening') };
    return { done: clean === lines.length, text: T`${clean} of ${lines.length} lines from memory` };
  }
  const n = c.minis[step.ref] || 0;
  if (n < MINI_NEED && replaced(step, profile)) return { done: true, text: T('you chose another opening') };
  return { done: n >= MINI_NEED, text: T`${Math.min(n, MINI_NEED)} of ${MINI_NEED} clean runs` };
}

// The step the learner is on, or null once the course is finished.
export function current(profile) {
  // With a level chosen the coach may take a step out of turn: that one is the current step while it is open.
  if (profile.level && profile.now) { const s = STEPS.find((x) => x.id === profile.now); if (s && !standing(s, profile).done) return s; }
  return STEPS.find((s) => !standing(s, profile).done) || null;
}

// Whether the moves so far are still the start of one of the opening's lines.
export function inBook(op, sans) {
  return op.lines.some((line) => { const m = lineMoves(line); return sans.length <= m.length && sans.every((s, i) => s === m[i]); });
}

/* ================= the warm-up: what has been passed comes back ================= */

// A passed idea comes back after 1 day, then 3, 7, 16 and 35, for as long as it is solved first try.
// A miss sends it back to the start. One opening line a day is replayed from memory, the one seen longest ago.
export const GAPS = [1, 3, 7, 16, 35];
const DAY = 86400000;
export const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; // his own day, not Greenwich's

export function recordWarm(profile, theme, ok, now = Date.now()) {
  const c = state(profile);
  const r = c.review[theme] || { n: -1, due: 0 };
  r.n = ok ? Math.min(r.n + 1, GAPS.length - 1) : -1;
  r.due = ok ? now + GAPS[r.n] * DAY - DAY / 2 : now;   // half a day early, so "tomorrow" means the next sitting
  c.review[theme] = r;
}

export function seenLine(profile, opId, lineId, now = Date.now()) {
  const c = state(profile);
  c.lineSeen[`${opId}/${lineId}`] = now;
  if ((c.openings[opId] || {})[lineId]) c.openings[opId][lineId] += 1;
}

// Today's warm-up: up to four passed ideas that are due, and one learned opening line.
export function warmup(profile, now = Date.now()) {
  const c = state(profile);
  const passed = STEPS.filter((s) => s.type === 'theme' && c.passed[s.id]).map((s) => s.ref);
  const due = passed.filter((t) => !c.review[t] || c.review[t].due <= now)
    .sort((a, b) => ((c.review[a] || { due: 0 }).due) - ((c.review[b] || { due: 0 }).due)).slice(0, 4);
  let line = null;
  // A learned line comes back after 1 day, then 3, 7, 16 and 35: the one most overdue first.
  for (const op of LIBRARY) {
    for (const l of op.lines) {
      const times = (c.openings[op.id] || {})[l.id];
      if (!times) continue;
      const seen = c.lineSeen[`${op.id}/${l.id}`] || 0;
      const late = now - seen - GAPS[Math.min(times, GAPS.length) - 1] * DAY + DAY / 2;
      if (late < 0) continue;
      if (!line || late > line.late) line = { op: op.id, line: l.id, late };
    }
  }
  return { themes: due, line: line ? { op: line.op, line: line.line } : null };
}

// What is left of today's warm-up, or null when it is done or there is nothing to warm up yet.
export function warmupLeft(profile, now = Date.now()) {
  const c = state(profile);
  if (!c.warm || c.warm.d !== dayOf(now)) c.warm = { d: dayOf(now), puzzles: false, line: false };
  const w = warmup(profile, now);
  const themes = c.warm.puzzles ? [] : w.themes;
  const line = c.warm.line ? null : w.line;
  return themes.length || line ? { themes, line } : null;
}

export const numberOf = (step) => STEPS.indexOf(step) + 1;
