// A learner's own finished games from Chess.com, read through the public data service that Chess.com offers for
// tools like this one (read-only, public data, no sign-in). Only games that are over are listed there.
// Nothing here reads Chess.com's pages, and none of it is of any use during a game.

const API = 'https://api.chess.com/pub/player/';
const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

// The service now and then refuses a request it would normally answer, so a refused one is asked once more.
async function get(url, again = true) {
  let r;
  try { r = await fetch(url, { headers: { Accept: 'application/json' } }); } catch {
    if (!again) throw new Error('unreachable');
    await new Promise((ok) => setTimeout(ok, 1200));
    return get(url, false);
  }
  if (r.status === 404) throw new Error('unknown');
  if (r.status === 429) throw new Error('busy');
  if (!r.ok) throw new Error('down');
  return r.json();
}

// One game of the service's monthly list, from the learner's side.
export function toItem(g, username) {
  const me = String(username).toLowerCase();
  const white = g.white || {}; const black = g.black || {};
  const mineIsWhite = String(white.username || '').toLowerCase() === me;
  const mine = mineIsWhite ? white : black; const theirs = mineIsWhite ? black : white;
  const code = String(mine.result || '');
  return {
    id: String(g.url || '').split('/').pop(), url: g.url || '', pgn: g.pgn, human: mineIsWhite ? 'w' : 'b',
    opponent: theirs.username || '?', oppRating: theirs.rating || null, myRating: mine.rating || null,
    result: code === 'win' ? 'win' : DRAWS.has(code) ? 'draw' : 'loss',
    timeClass: g.time_class || '', end: (g.end_time || 0) * 1000,
  };
}

// The learner's latest finished games, newest first. One request after another, as the service asks.
export async function recentGames(username, limit = 12, again = true) {
  const name = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,25}$/.test(name)) throw new Error('name');
  const months = ((await get(`${API}${name}/games/archives`, again)).archives || []).filter((u) => /^https:\/\/api\.chess\.com\/pub\/player\//.test(u));
  const out = [];
  for (const url of months.slice(-2).reverse()) {
    const games = ((await get(url, again)).games || []).slice().reverse();
    for (const g of games) {
      if (g.rules !== 'chess' || !g.pgn) continue; // standard chess only
      out.push(toItem(g, name));
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/* ---------- several games in one piece of text (pasted, or a downloaded file) ---------- */

export function splitGames(text) {
  const raw = String(text || '').replace(/\r/g, '').trim();
  if (!raw) return [];
  const parts = raw.split(/\n(?=\[Event\s)/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : [raw];
}

const header = (text, key) => { const m = new RegExp(`\\[${key}\\s+"([^"]*)"\\]`).exec(text); return m ? m[1] : ''; };

// The name that plays in every game of a batch: the learner's own.
export function playerIn(texts) {
  if (texts.length < 2) return '';
  const first = [header(texts[0], 'White'), header(texts[0], 'Black')].filter(Boolean);
  return first.find((n) => texts.every((t) => header(t, 'White') === n || header(t, 'Black') === n)) || '';
}

export function colourOf(text, name) {
  if (!name) return null;
  const n = name.toLowerCase();
  if (header(text, 'White').toLowerCase() === n) return 'w';
  if (header(text, 'Black').toLowerCase() === n) return 'b';
  return null;
}

// A short fingerprint of a game's moves, to tell when the same game is brought in a second time.
export function signature(startFen, moves) {
  const s = `${startFen} ${moves.join(' ')}`; let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `${(h >>> 0).toString(36)}-${moves.length}`;
}
