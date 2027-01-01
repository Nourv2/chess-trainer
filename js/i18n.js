// Languages. English is written in the code itself; every other language is a catalogue that maps the
// English template to its translation. A sentence is marked for translation by the tag t:
//     t`Your ${piece} on ${square} is under attack.`
// is looked up as "Your {0} on {1} is under attack." A catalogue entry is either a string with the same
// {0} {1} places, in any order, or a function (shown, raw) => string for sentences whose grammar depends
// on a value (plurals, gender). A sentence with no entry is shown in English and counted in `missing`.
//
// The language is fixed when the page loads; changing it reloads the page. Words that the code builds
// sentences from (piece names, "your knight on f3", "3 points", lists) come from the language's helpers in L.

export const LANGS = { en: 'English', ar: 'العربية', fr: 'Français', es: 'Español' };
export const READY = ['en', 'ar', 'fr', 'es']; // languages whose catalogue is complete: only these can be picked on the page
const KEY = 'chess-trainer-lang';

function pick() {
  const forced = typeof globalThis.__lang === 'string' ? globalThis.__lang : null; // set by tests
  if (forced && LANGS[forced]) return forced;
  try {
    const q = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('lang');
    if (q && READY.includes(q)) return q;
    const saved = globalThis.localStorage ? globalThis.localStorage.getItem(KEY) : null;
    if (saved && READY.includes(saved)) return saved;
  } catch { /* storage refused: fall through */ }
  return 'en'; // a language is offered, never guessed: the learner picks it once
}

export const lang = pick();
let mod = null;
const CATALOGUES = { ar: () => import('./lang/ar.js'), fr: () => import('./lang/fr.js'), es: () => import('./lang/es.js') };
if (CATALOGUES[lang]) { try { mod = await CATALOGUES[lang](); } catch { mod = null; await freshen(); } }

// A catalogue that is not there means that this device holds an older copy of the program than the site does: its files
// have other names now. The program is then fetched anew, past every cache, and the page starts again; once per visit.
// With no network nothing is thrown away: the page carries on in English.
async function freshen() {
  const g = globalThis; const MARK = 'chess-trainer-freshened';
  if (!g.document || !g.location || !g.fetch) return;
  try {
    if (g.sessionStorage.getItem(MARK) === lang) return;
    const entry = g.document.querySelector('script[type="module"][src]');
    const files = [g.location.href.split('#')[0], ...(entry ? [entry.src] : [])];
    const got = await Promise.all(files.map((f) => g.fetch(f, { cache: 'reload' })));
    if (!got.every((r) => r.ok)) return;
    g.sessionStorage.setItem(MARK, lang);
    if (g.caches) for (const k of await g.caches.keys()) if (k.startsWith('chess-trainer-')) await g.caches.delete(k);
    const workers = g.navigator && g.navigator.serviceWorker ? await g.navigator.serviceWorker.getRegistrations() : [];
    for (const w of workers) await w.unregister();
    await Promise.all(files.map((f) => g.fetch(f, { cache: 'reload' })));
    // Outside this module: Safari does not start again while a module is still waiting for something. The short wait only
    // keeps the wrong language from flashing up; whatever happens, the page then goes on.
    setTimeout(() => g.location.reload(), 0);
    await new Promise((done) => { setTimeout(done, 1500); });
  } catch { /* no network or no storage: English it is */ }
}
export const rtl = Boolean(mod && mod.rtl);
const CAT = mod ? mod.catalog : null;
export const missing = new Set();

export function setLang(code) {
  if (!READY.includes(code) || code === lang) return;
  try { globalThis.localStorage.setItem(KEY, code); } catch { /* cannot be kept: the reload below falls back */ }
  try { // an address that names a language would win over the choice just made
    const u = new URL(globalThis.location.href);
    if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); globalThis.history.replaceState(null, '', u); }
  } catch { /* the address stays as it is */ }
  globalThis.location.reload();
}

/* ---------- English: the words sentences are built from ---------- */

const EN = {
  NAME: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  yours: (p) => `your ${EN.NAME[p.type]} on ${p.square}`,
  theirs: (p) => `their ${EN.NAME[p.type]} on ${p.square}`,
  pts: (n) => `${n} point${n === 1 ? '' : 's'}`,
  worth: (n) => ({ 1: 'a pawn', 2: 'two pawns', 3: 'a piece', 5: 'a rook', 9: 'a queen' }[n] || `${n} points`),
  times: (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`),
  list: (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`),
  cap: (s) => s.charAt(0).toUpperCase() + s.slice(1),
  side: (c) => (c === 'w' ? 'White' : 'Black'),
  theirKing: 'their king', yourKing: 'your king',
};
export const L = mod && mod.words ? { ...EN, ...mod.words } : EN;

/* ---------- moves and squares inside a sentence ---------- */

const FIG = { K: '\u2654', Q: '\u2655', R: '\u2656', B: '\u2657', N: '\u2658' };
const SAN = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
const LATIN = /[A-Za-z0-9]/;
// A move is written with a picture of the piece, so that no language needs its own letters for them.
export const figurine = (san) => String(san).replace(/[KQRBN]/g, (c) => FIG[c]);
const isolate = (s) => (rtl && LATIN.test(s) ? `\u2066${s}\u2069` : s); // left-to-right text keeps its order inside right-to-left

function show(v) {
  if (typeof v === 'number') return isolate(String(v));
  if (typeof v !== 'string') return v === null || v === undefined ? '' : String(v);
  const parts = v.split(' ');
  if (parts.every((p) => SAN.test(p))) return isolate(parts.map(figurine).join(' ')); // one move or a line of moves
  return /^[\u0000-\u024F\s]+$/.test(v) ? isolate(v) : v; // all-Latin leftovers (a name, a square) are kept in their own order
}

const keyOf = (strings) => (strings.length === 1 ? strings[0] : strings.reduce((a, s, i) => `${a}{${i - 1}}${s}`));
// A catalogue is keyed by a short id made from the English template, so a translation never has to repeat the English.
export function idOf(key) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
const ids = new Map();
const idFor = (k) => { let v = ids.get(k); if (!v) { v = idOf(k); ids.set(k, v); } return v; };
const english = (strings, vals) => (strings.length === 1 ? strings[0] : strings.reduce((a, s, i) => a + vals[i - 1] + s));

// The tag. Also callable with a plain string: t('Next position').
export function t(strings, ...vals) {
  const parts = typeof strings === 'string' ? [strings] : strings;
  if (!CAT) return english(parts, vals);
  const k = keyOf(parts);
  const e = CAT[idFor(k)];
  if (e === undefined) { missing.add(k); return english(parts, vals); }
  const shown = vals.map(show);
  return typeof e === 'function' ? e(shown, vals) : e.replace(/\{(\d+)\}/g, (_, i) => shown[Number(i)]);
}
// Marks a sentence for the catalogue without translating it yet (for tables that are translated when used).
export const mark = (strings, ...vals) => english(typeof strings === 'string' ? [strings] : strings, vals);
