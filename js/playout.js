// Playing on from a position until it is won: what counts as done, and which position comes next. No page, no engine.

export const MOVES = 12;     // his moves in one go, at most

// What he has to reach from where he starts (both in chances to win, 0 to 100): a won position stays won,
// a level one stays level, and in a worse one he may not get any worse.
export function goalFrom(start) {
  if (start >= 80) return { kind: 'win', need: 80 };
  if (start >= 60) return { kind: 'keep', need: 60 };
  return { kind: 'hold', need: Math.max(12, Math.min(44, Math.round(start - 8))) };
}
export const reached = (goal, result, end) => result === 'win' || (result !== 'loss' && end >= goal.need);

// His own mistakes as positions to play on from. A card remembers its tries and whether it was won back.
export const standing = (cards) => ({ all: cards.length, won: cards.filter((c) => c.out && c.out.won).length });
export function nextCard(cards, skip = null) {
  const open = cards.filter((c) => !(c.out && c.out.won) && c.id !== skip);
  // Newest mistakes first; one he has just failed waits behind the others.
  return open.sort((a, b) => ((a.out && a.out.t) || 0) - ((b.out && b.out.t) || 0) || (b.made || 0) - (a.made || 0))[0] || cards.find((c) => c.id === skip && !(c.out && c.out.won)) || null;
}
export function noteTry(card, won, now = Date.now()) {
  const was = card.out || { n: 0, won: 0 };
  card.out = { n: was.n + 1, won: was.won || (won ? 1 : 0), t: now };
}
