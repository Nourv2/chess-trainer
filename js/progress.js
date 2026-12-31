// How he is getting on, week by week, worked out from the finished games. No page, no engine.
//
// The list of games keeps the last 80 only, so every week is also kept as a small row in the profile (profile.weeks).
// A row is always worked out again from the games that are there; the fuller of the two stays.

const REAL = ['game', 'free', 'import'];
const SHOWN = 26;            // half a year of weeks
const KEPT = 104;
const real = (list) => list.filter((g) => REAL.includes(g.kind) && Number.isFinite(g.t) && (g.plies >= 12 || g.mate));
const slipsOf = (g) => (g.blunders || 0) + (g.mistakes || 0);

// The Monday of a day, as text: the name of its week.
export function weekOf(t) {
  const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rowOf(games) {
  const n = (f) => games.reduce((a, g) => a + f(g), 0);
  return {
    g: games.length, won: n((g) => (g.result === 'win' ? 1 : 0)), lost: n((g) => (g.result === 'loss' ? 1 : 0)),
    mv: n((g) => Math.ceil((g.plies || 0) / 2)), b: n((g) => g.blunders || 0), m: n((g) => g.mistakes || 0),
  };
}

// Called whenever something was finished: brings the rows up to date and notes where the puzzle rating stands.
export function remember(profile, list, puzzle = null, now = Date.now()) {
  const weeks = profile.weeks || (profile.weeks = {});
  const by = {};
  for (const g of real(list)) (by[weekOf(g.t)] = by[weekOf(g.t)] || []).push(g);
  for (const [w, games] of Object.entries(by)) if (!weeks[w] || !(weeks[w].g > games.length)) weeks[w] = { ...weeks[w], ...rowOf(games) };
  if (Number.isFinite(puzzle)) { const w = weekOf(now); weeks[w] = { g: 0, won: 0, lost: 0, mv: 0, b: 0, m: 0, ...weeks[w], r: Math.round(puzzle) }; }
  const names = Object.keys(weeks).sort();
  for (const w of names.slice(0, Math.max(0, names.length - KEPT))) delete weeks[w];
  return weeks;
}

// The weeks to draw, oldest first. Slips are counted per 40 of his moves, so that long and short games compare fairly.
export function weekly(profile) {
  return Object.entries(profile.weeks || {}).filter(([w, x]) => /^\d{4}-\d\d-\d\d$/.test(w) && x && typeof x === 'object').sort(([a], [b]) => (a < b ? -1 : 1)).slice(-SHOWN).map(([w, x]) => ({
    week: w, games: x.g || 0, won: x.won || 0, lost: x.lost || 0,
    slips: x.mv >= 20 ? Math.round((((x.b || 0) + (x.m || 0)) / x.mv) * 400) / 10 : null, puzzle: Number.isFinite(x.r) ? x.r : null,
  }));
}

// His rating in the games he brings in, as their text gives it: one point a day, the last one of that day.
export function noteRating(profile, t, rating) {
  if (!Number.isFinite(rating) || rating < 100 || rating > 3500 || !Number.isFinite(t)) return;
  const all = (profile.ratings || []).filter((x) => Array.isArray(x) && x.length === 2);
  const day = new Date(t).toDateString();
  profile.ratings = [...all.filter((x) => new Date(x[0]).toDateString() !== day || x[0] > t), ...(all.some((x) => new Date(x[0]).toDateString() === day && x[0] > t) ? [] : [[t, Math.round(rating)]])]
    .sort((a, b) => a[0] - b[0]).slice(-200);
}

// Each kind of mistake, in his last games against the ones before them, per game.
export const SPAN = 8;
export function trends(list, least = 3) {
  const games = real(list).filter((g) => !g.rival);
  const now = games.slice(-SPAN); const then = games.slice(-SPAN * 2, -SPAN);
  const rate = (gs, tag) => gs.reduce((a, g) => a + ((g.tags || {})[tag] || 0), 0) / (gs.length || 1);
  const known = then.length >= least;
  const tags = [...new Set([...now, ...then].flatMap((g) => Object.keys(g.tags || {})))].filter((t) => t !== 'other');
  const rows = tags.map((tag) => {
    const a = rate(now, tag); const b = known ? rate(then, tag) : null;
    // One slip more or less over eight games is chance; it needs to move by a third and by more than that.
    const moved = known && Math.abs(a - b) > 0.25 && Math.abs(a - b) >= 0.3 * Math.max(a, b);
    return { tag, now: a, then: b, way: moved ? (a < b ? 'better' : 'worse') : known ? 'same' : 'new' };
  }).filter((x) => x.now > 0 || x.way === 'better').sort((x, y) => y.now - x.now || (y.then || 0) - (x.then || 0));
  return { games: now.length, before: known ? then.length : 0, rows };
}

// What went wrong in the games he lost lately, the most frequent first.
export function losses(list) {
  const lost = real(list).filter((g) => !g.rival && g.result === 'loss').slice(-10);
  const count = {}; const inGames = {};
  for (const g of lost) for (const [t, n] of Object.entries(g.tags || {})) if (t !== 'other') { count[t] = (count[t] || 0) + n; inGames[t] = (inGames[t] || 0) + 1; }
  const rows = Object.keys(count).map((tag) => ({ tag, times: count[tag], games: inGames[tag] })).sort((a, b) => b.games - a.games || b.times - a.times).slice(0, 3);
  return { games: lost.length, clean: lost.filter((g) => !slipsOf(g)).length, thrown: lost.filter((g) => (g.peakWin || 0) >= 90).length, rows };
}
