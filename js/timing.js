// How he uses his time: which slips were played in a hurry, and where a long think bought nothing. No page, no engine.

export const HURRY = 5000;   // a move played faster than this had no real look at it
const LONG = 25000;   // a think longer than this should have a reason
const BOOK = 5;              // the first moves are known ones: playing them fast is right

const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const moveNo = (r) => Math.ceil(r.ply / 2);

// The [%clk] notes in the text of a game, one per move, in milliseconds; null when a move has none.
export function clocksOf(text) {
  const all = [...String(text || '').matchAll(/\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g)];
  return all.map((m) => Math.round((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000));
}
// What each move took, from what was left on the clock after it. "600+5" gives five seconds back after every move.
export function spentPerMove(text, moves) {
  const clocks = clocksOf(text);
  if (clocks.length !== moves) return null;
  const tc = /\[TimeControl\s+"(\d+)(?:\+(\d+))?"\]/.exec(String(text));
  const bonus = tc && tc[2] ? Number(tc[2]) * 1000 : 0;
  const start = tc ? Number(tc[1]) * 1000 : null;
  return clocks.map((left, i) => {
    const before = i >= 2 ? clocks[i - 2] : start;
    return before === null ? null : Math.max(0, before - left + bonus);
  });
}

// One finished game: the slips played in a hurry and the long thinks that changed nothing. null with too few timed moves.
export function timing(recs) {
  const own = recs.filter((r) => Number.isFinite(r.ms) && !r.undone && !r.guarded);
  if (own.length < 8) return null;
  const slips = own.filter((r) => (r.cls === 'mistake' || r.cls === 'blunder') && moveNo(r) > BOOK);
  const hurried = slips.filter((r) => r.ms < HURRY);
  // Nothing was at stake: he was not in danger, no single move stood out, and he found a sound one anyway.
  const idle = own.filter((r) => r.ms >= LONG && Number.isFinite(r.gap) && r.gap < 6 && (r.cls === 'best' || r.cls === 'good')).sort((a, b) => b.ms - a.ms);
  const pick = (r) => ({ ply: r.ply, san: r.san, s: Math.round(r.ms / 1000) });
  return {
    n: own.length, total: Math.round(own.reduce((a, r) => a + r.ms, 0) / 1000), mid: Math.round(middle(own.map((r) => r.ms)) / 1000),
    slips: slips.length, hurried: hurried.slice(0, 6).map(pick), idle: idle.slice(0, 6).map(pick),
    thought: slips.filter((r) => r.ms >= LONG).length,
  };
}

// Several games together, for the progress page.
export function habit(games) {
  const timed = games.filter((g) => g.time && g.time.n);
  if (timed.length < 2) return null;
  const sum = (f) => timed.reduce((a, g) => a + f(g.time), 0);
  const slips = sum((t) => t.slips); const hurried = sum((t) => t.hurried.length); const idle = sum((t) => t.idle.length);
  const pace = Math.round(sum((t) => t.total) / Math.max(1, sum((t) => t.n)));
  const kind = slips >= 3 && hurried / slips >= 0.4 ? 'hurry' : idle >= timed.length ? 'idle' : 'fine';
  return { games: timed.length, slips, hurried, idle, pace, kind };
}
