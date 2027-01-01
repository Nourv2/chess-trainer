// A learner's whole save as one piece of text, to copy here and paste into another Chess Trainer. No server is
// involved: the text itself holds the progress (squeezed small), so it works with no internet on either side.
//
//   CT1z<base64 of the deflated JSON>.<crc32 of that base64, 8 hex digits>      (CT1r: not squeezed, for old browsers)

const HEAD = 'CT1';
const MOST = 20e6; // a save is far smaller; anything that unpacks to more than this is not one
const ROOM = 90000; // characters of full games (as JSON) that travel along, newest first

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc(text) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < text.length; i++) c = TABLE[(c ^ text.charCodeAt(i)) & 255] ^ (c >>> 8);
  return ((c ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}

const toB64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replace(/=+$/, '');
};
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function through(bytes, stream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > MOST) { reader.cancel().catch(() => {}); throw new Error('too big'); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function pack(save) {
  const bytes = new TextEncoder().encode(JSON.stringify(save));
  const small = typeof CompressionStream === 'function';
  const body = `${small ? 'z' : 'r'}${toB64(small ? await through(bytes, new CompressionStream('deflate')) : bytes)}`;
  return `${HEAD}${body}.${crc(body)}`;
}

const isObj = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
// The learner's record with every field in the shape the trainer expects. A field that is something else (a damaged
// copy, a text edited by hand) is dropped, and the trainer starts that part afresh instead of failing on it.
const OBJ = ['settings', 'famous', 'reviews', 'drills', 'course', 'path', 'openings', 'puzzles', 'lessons', 'skills', 'today', 'focusTheme', 'deep', 'arena', 'learn', 'weeks', 'punish', 'daily', 'keep'];
const INNER = {
  course: { obj: ['passed', 'recent', 'skip', 'minis', 'openings', 'review', 'warm', 'lineSeen', 'planSeen', 'deep'], arr: [] },
  path: { obj: ['done', 'seen'], arr: ['checks', 'log'] },
  openings: { obj: [], arr: ['picks'] },
};
export function tidyProfile(p) {
  if (!isObj(p)) return { settings: {} };
  for (const k of OBJ) if (k in p && !isObj(p[k])) delete p[k];
  for (const k of ['notes', 'chat', 'ratings']) if (k in p && !Array.isArray(p[k])) delete p[k];
  for (const k of ['level', 'color', 'lastColor', 'lastStyle']) if (k in p && p[k] !== null && typeof p[k] !== 'string') delete p[k];
  for (const [k, { obj, arr }] of Object.entries(INNER)) {
    if (!p[k]) continue;
    for (const x of obj) if (x in p[k] && !isObj(p[k][x])) delete p[k][x];
    for (const x of arr) if (x in p[k] && !Array.isArray(p[k][x])) delete p[k][x];
  }
  if (p.path && p.path.checks) p.path.checks = p.path.checks.filter((c) => isObj(c) && isObj(c.facts || {}) && Array.isArray(c.weak || []));
  if (p.puzzles) for (const [k, v] of Object.entries(p.puzzles)) if (!Array.isArray(v)) delete p.puzzles[k];
  const whole = (v, lo, hi, d) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : d);
  p.stage = whole(p.stage, 1, 99, 1); p.bot = whole(p.bot, 0, 11, 0);
  if (!isObj(p.settings)) p.settings = {};
  if (!Number.isFinite(p.started)) p.started = Date.now();
  p.reviews = { seen: 0, right: 0, ...(p.reviews || {}) }; p.drills = p.drills || {}; p.notes = p.notes || [];
  return p;
}
export const tidyList = (doc, key) => ({ ...(isObj(doc) ? doc : {}), [key]: isObj(doc) && Array.isArray(doc[key]) ? doc[key].filter(isObj) : [] });

// Only what a save can hold, in the shapes the trainer expects; null when it is something else.
export function check(save) {
  if (!isObj(save) || save.app !== 'chess-trainer' || !isObj(save.data)) return null;
  const { profile, games, deck, extra } = save.data;
  if (!isObj(profile) || !isObj(profile.settings)) return null;
  if (games !== undefined && !(isObj(games) && Array.isArray(games.list) && games.list.every(isObj))) return null;
  if (deck !== undefined && !(isObj(deck) && Array.isArray(deck.cards) && deck.cards.every(isObj))) return null;
  const kept = {};
  if (isObj(extra)) for (const [k, v] of Object.entries(extra)) if (/^(g-\d+|live)$/.test(k) && isObj(v)) kept[k] = v;
  const made = Date.parse(save.saved);
  tidyProfile(profile);
  return { profile, games: games || { list: [] }, deck: deck || { cards: [] }, extra: kept, made: Number.isFinite(made) ? made : 0 };
}

// What was pasted -> { save } or { error: 'empty' | 'none' | 'cut' | 'newer' | 'old browser' | 'bad' }.
// Spaces and line breaks that a message app put in are ignored, and so is any text around the code.
export async function unpack(text) {
  const raw = String(text || '').trim();
  if (!raw) return { error: 'empty' };
  if (raw[0] === '{') { // the text of a backup file
    try { const save = check(JSON.parse(raw)); return save ? { save } : { error: 'none' }; } catch { return { error: 'none' }; }
  }
  const flat = raw.replace(/[\s\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, '');
  const m = /CT1([zr][A-Za-z0-9+/]+)\.([0-9a-f]{8})/.exec(flat);
  if (!m) return { error: /CT1[zr]/.test(flat) ? 'cut' : /CT[2-9]/.test(flat) ? 'newer' : 'none' };
  if (crc(m[1]) !== m[2]) return { error: 'cut' };
  try {
    let bytes = fromB64(m[1].slice(1));
    if (m[1][0] === 'z') {
      if (typeof DecompressionStream !== 'function') return { error: 'old browser' };
      bytes = await through(bytes, new DecompressionStream('deflate'));
    }
    const save = check(JSON.parse(new TextDecoder().decode(bytes)));
    return save ? { save } : { error: 'bad' };
  } catch { return { error: 'bad' }; }
}

// Everything worth carrying: progress, mistakes, all game results, an unfinished game, and the moves of as many
// recent games as fit.
export async function collect(store) {
  const { profile, games, deck } = store.data;
  const extra = {};
  const ids = games.list.map((g) => g.id).filter(Boolean).slice(-40).reverse();
  const [live, ...docs] = await Promise.all(['live', ...ids].map((id) => store.getDoc(id).catch(() => null)));
  if (live) extra.live = live;
  let room = ROOM;
  ids.forEach((id, i) => {
    if (!docs[i]) return;
    room -= JSON.stringify(docs[i]).length;
    if (room >= 0) extra[id] = docs[i];
  });
  return { app: 'chess-trainer', v: 1, saved: new Date().toISOString(), data: { profile, games, deck, extra } };
}

export const latest = (games) => games.list.reduce((t, g) => Math.max(t, Number(g.t) || 0), 0);
