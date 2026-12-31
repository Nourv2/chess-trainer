// Where progress lives. If the page can use an account-backed store it does (private to you, survives
// across devices): the Claude account inside Claude, or the visitor's own account on the public website
// (see cloud.js). Otherwise it falls back to this browser's storage.
//
// Three fixed documents hold the profile, the list of game summaries and the mistake deck.
// Other documents are read and written by name: "live" for an unfinished game, and one
// "g-<time>" document per finished game with its full move list and the coach's comments.

import { check, tidyProfile, tidyList } from './save.js';

const LOCAL_KEY = 'chess-trainer-v1';
const DOCS = ['profile', 'games', 'deck'];

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const plain = (x) => JSON.parse(JSON.stringify(x));

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null') || {}; } catch { return {}; }
}
function writeLocal(all) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); return true; } catch { return false; }
}

export function defaults() {
  return {
    profile: { v: 1, stage: 1, bot: 0, color: 'w', settings: { guard: true, feedback: true }, reviews: { seen: 0, right: 0 }, drills: {}, notes: [], started: Date.now() },
    games: { list: [] },
    deck: { cards: [] },
  };
}

// Two copies of the same person's games or mistakes, joined: nothing that is in only one of them is lost.
function joinGames(a, b) {
  const seen = new Map(); for (const g of [...a.list, ...b.list]) { const k = g.id || `t${g.t}`; if (!seen.has(k)) seen.set(k, g); }
  return { ...a, list: [...seen.values()].sort((x, y) => (x.t || 0) - (y.t || 0)).slice(-80) };
}
function joinCards(a, b) {
  const seen = new Map(); for (const c of [...a.cards, ...b.cards]) { const k = c.id || c.fen; const old = seen.get(k); if (!old || (c.seen || 0) > (old.seen || 0)) seen.set(k, c); }
  return { ...a, cards: [...seen.values()] };
}
const shaped = (d, v) => (d === 'profile' ? tidyProfile(v) : tidyList(v, d === 'games' ? 'list' : 'cards'));

// In Claude the copy on this device carries `sync`: { uid, unsent: { name: time }, fresh }. A document stays listed as unsent
// until the account has confirmed it, so what was played while the account could not be reached is sent later, not lost.
export async function openStore(cloud = null) {
  let ref = null; // (name) => document reference in the account store
  let stamped = false; let uid = null; let trouble = null; // what the learner should know about saving: 'away' | 'unsent' | 'full'
  let told = () => {}; const warn = (what) => { if (trouble === what) return; trouble = what; told(what); }; // the website's accounts: every document carries the time it was saved
  try {
    if (window.claude && window.claude.use) {
      const [db, user] = await withTimeout(Promise.all([window.claude.use('db'), window.claude.use('user')]), 8000);
      uid = db && user ? await withTimeout(user.id(), 5000) : null;
      if (uid) ref = (name) => db.doc(`data/users/${uid}/${name}`);
    }
  } catch { ref = null; if (readLocal().sync) warn('away'); }
  if (!ref && cloud && cloud.user) { uid = cloud.user.uid; ref = (name) => cloud.ref(name); stamped = true; }

  const data = defaults();
  const local = readLocal();
  const mine = !stamped && local.sync && (!uid || local.sync.uid === uid) ? local.sync : null; // this device's copy belongs to this account
  // On the website: is the copy on this device this account's own (then the newer of the two wins, so play
  // without internet is not lost), or progress made here before any sign-in (then a new account takes it over)?
  const own = stamped && local.meta && local.meta.uid === uid ? local.meta : null;
  const guest = stamped && !local.meta && Boolean(local.profile);
  const newer = []; const revs = {};
  let mode = ref ? 'account' : 'browser';
  let accountEmpty = false;

  if (ref) {
    try {
      const snaps = await withTimeout(Promise.all(DOCS.map((d) => ref(d).get())), 10000);
      // A cached "not found" is not proof that nothing is stored, so never write over it.
      if (snaps.some((s) => !s.exists && s.metadata && s.metadata.fromCache)) throw new Error('unconfirmed');
      accountEmpty = snaps.every((s) => !s.exists);
      snaps.forEach((s, i) => {
        const d = DOCS[i];
        if (own && local[d] && (own.t[d] || 0) > (s.exists ? s.t || 0 : 0)) { data[d] = { ...data[d], ...local[d] }; newer.push(d); return; }
        if (s.exists) data[d] = { ...data[d], ...structuredClone(s.data()) };
        if (!stamped) revs[d] = data[d].rev || null;
        if (mine && mine.unsent && mine.unsent[d] && local[d]) { // written here, never confirmed by the account
          if (d === 'games') data[d] = joinGames(shaped(d, data[d]), shaped(d, local[d]));
          else if (d === 'deck') data[d] = joinCards(shaped(d, data[d]), shaped(d, local[d]));
          else if (!mine.fresh || !s.exists) data[d] = { ...data[d], ...local[d] };
          newer.push(d);
        }
      });
    } catch {
      mode = 'browser';
      if (!stamped) warn('away');
      ref = null;
    }
  }
  const adopt = mode === 'account' && stamped && accountEmpty && guest; // a new account takes over what was played here
  if (mode === 'browser' || (accountEmpty && (!stamped || guest || own))) {
    for (const d of DOCS) if (local[d]) data[d] = { ...data[d], ...local[d] };
  }
  for (const d of DOCS) data[d] = shaped(d, data[d]);
  data.profile.settings = { ...defaults().profile.settings, ...(data.profile.settings || {}) };

  // Several documents of this device's copy at once. False when the browser has no room or refuses.
  const keep = (change) => { const all = readLocal(); change(all); const ok = writeLocal(all); if (!ok) warn('full'); else if (trouble === 'full') warn(null); return ok; };
  const syncing = !stamped && Boolean(uid || local.sync);
  const mark = (all, names) => { if (!syncing) return; all.sync = all.sync && (!uid || all.sync.uid === uid) ? all.sync : { uid, unsent: {} }; all.sync.unsent = all.sync.unsent || {}; const now = Date.now(); for (const n of names) all.sync.unsent[n] = now; };

  // One write at a time per document; a newer write replaces a waiting one. What fails is tried again.
  const pending = new Map(); // name -> { busy, next }  (next: undefined | { value } | { remove: true })
  const failures = new Map(); let again = null; let waits = 0;
  function retry() { again = null; const jobs = [...failures]; failures.clear(); for (const [name, job] of jobs) push(name, job); }
  async function push(name, job) {
    const s = pending.get(name) || { busy: false, next: undefined };
    pending.set(name, s);
    if (s.busy) { s.next = job; return; }
    s.busy = true;
    try {
      if (job.remove) await withTimeout(ref(name).delete(), 30000); else await withTimeout(ref(name).set(plain(job.value), job.t), 30000);
      if (name in revs || DOCS.includes(name)) revs[name] = job.value ? job.value.rev || null : null;
      if (syncing && !s.next) { const all = readLocal(); if (all.sync && all.sync.unsent && name in all.sync.unsent) { delete all.sync.unsent[name]; if (DOCS.includes(name)) delete all.sync.fresh; writeLocal(all); } }
      if (!failures.size && trouble === 'unsent') { waits = 0; warn(null); }
    } catch {
      if (!s.next) { failures.set(name, job); warn('unsent'); if (!again) { again = setTimeout(retry, [4000, 15000, 60000][Math.min(waits, 2)]); waits += 1; } }
    }
    s.busy = false;
    if (s.next) { const next = s.next; s.next = undefined; failures.delete(name); push(name, next); }
  }
  if (globalThis.addEventListener) {
    globalThis.addEventListener('online', () => { if (failures.size) { clearTimeout(again); retry(); } });
  }

  if (!stamped && uid && ref) { // a copy of the account on this device, for when it cannot be reached
    keep((all) => {
      const old = mine && mine.unsent ? mine.unsent : {}; const extra = all.extra || {};
      all.sync = { uid, unsent: {} }; for (const d of DOCS) all[d] = data[d];
      for (const n of [...newer, ...Object.keys(old).filter((k) => !DOCS.includes(k))]) all.sync.unsent[n] = Date.now();
      all.extra = extra;
    });
    for (const d of newer) push(d, { value: data[d], t: Date.now() });
    if (mine && mine.unsent) for (const n of Object.keys(mine.unsent)) if (!DOCS.includes(n)) { const v = (local.extra || {})[n]; push(n, v ? { value: v } : { remove: true }); }
  } else if (syncing && !ref && !local.profile) keep((all) => { all.sync = { uid, unsent: {}, fresh: true }; }); // nothing known of him: what he does now may add to his record, never replace it

  if (stamped && mode === 'account') {
    // What was on this device before an existing account's progress replaced it is kept once, in case it is wanted back.
    if (!accountEmpty && guest) { try { localStorage.setItem(`${LOCAL_KEY}-guest`, JSON.stringify(local)); } catch { /* no room: nothing kept */ } }
    const t0 = Date.now();
    const all = adopt || own ? readLocal() : {};
    all.meta = { uid, t: { ...(own ? own.t : {}) } };
    for (const d of DOCS) { all[d] = data[d]; if (adopt) all.meta.t[d] = t0; }
    writeLocal(all);
    for (const d of (adopt ? DOCS : newer)) push(d, { value: data[d], t: all.meta.t[d] || t0 });
    if (adopt) for (const [name, v] of Object.entries(local.extra || {})) push(name, { value: v, t: t0 });
  }

  const quiet = () => ![...pending.values()].some((p) => p.busy) && !failures.size;
  // Has another tab or another device saved something since? Then what is on this screen is old.
  async function outdated() {
    const all = readLocal();
    if (DOCS.some((d) => all[d] && all[d].rev && all[d].rev !== data[d].rev && all[d].rev !== local0[d])) return true;
    if (!ref || stamped || !quiet()) return false;
    try {
      const snaps = await withTimeout(Promise.all(DOCS.map((d) => ref(d).get())), 8000);
      return quiet() && snaps.some((x, i) => x.exists && !(x.metadata && x.metadata.fromCache) && (x.data().rev || null) !== (revs[DOCS[i]] || null));
    } catch { return false; }
  }
  const local0 = Object.fromEntries(DOCS.map((d) => [d, (readLocal()[d] || {}).rev])); // what this device held when the page opened
  let writes = 0; const me = Math.random().toString(36).slice(2, 8);

  return {
    data,
    get mode() { return mode; },
    get trouble() { return trouble; },
    onTrouble(fn) { told = fn; if (trouble) fn(trouble); },
    outdated,
    get account() { return stamped && mode === 'account' ? cloud.user : null; },
    // Resolves when everything waiting to be sent to the account has been sent.
    async flush() { for (let i = 0; i < 100 && [...pending.values()].some((s) => s.busy); i++) await new Promise((r) => setTimeout(r, 100)); return quiet(); },
    // Removes this device's copy (after signing out, so the next person here starts clean).
    forgetLocal() { try { localStorage.removeItem(LOCAL_KEY); } catch { /* nothing to remove */ } },

    // Call after changing data[doc], and only in response to something the learner did.
    save(...docs) {
      const now = Date.now(); writes += 1;
      for (const d of docs) data[d].rev = `${now.toString(36)}-${me}${writes}`;
      const ok = keep((all) => {
        for (const d of docs) all[d] = data[d];
        if (stamped) all.meta = { uid, t: { ...(all.meta && all.meta.uid === uid ? all.meta.t : {}), ...Object.fromEntries(docs.map((d) => [d, now])) } };
        mark(all, docs);
      });
      if (ref) for (const d of docs) push(d, { value: data[d], t: now });
      return ok || Boolean(ref);
    },

    // Named documents outside the three above.
    async getDoc(name) {
      if (ref) {
        try {
          const snap = await withTimeout(ref(name).get(), 8000);
          if (snap.exists) return structuredClone(snap.data());
          if (!(snap.metadata && snap.metadata.fromCache)) return null;
        } catch { /* fall through to this browser's copy */ }
      }
      const extra = readLocal().extra || {};
      return extra[name] || null;
    },
    putDoc(name, value) {
      const ok = keep((all) => { all.extra = { ...(all.extra || {}), [name]: plain(value) }; mark(all, [name]); });
      if (ref) push(name, { value });
      return ok || Boolean(ref);
    },
    deleteDoc(name) {
      const all = readLocal();
      if (all.extra && name in all.extra) { delete all.extra[name]; mark(all, [name]); writeLocal(all); }
      if (ref) push(name, { remove: true });
    },

    // Everything saved on this device, as text for a backup file.
    exportAll() {
      return JSON.stringify({ app: 'chess-trainer', v: 1, saved: new Date().toISOString(), data: { ...plain({ profile: data.profile, games: data.games, deck: data.deck }), extra: readLocal().extra || {} } });
    },
    // Puts another save in place of this one, here and in the account when there is one. The save it replaces is
    // kept under "before-…", so it can be brought back. Resolves to false when it could not be stored.
    async replaceAll({ profile, games, deck, extra }) {
      const old = plain({ profile: data.profile, games: data.games, deck: data.deck });
      const live = await this.getDoc('live').catch(() => null);
      const aside = { ...Object.fromEntries(DOCS.map((d) => [`before-${d}`, old[d]])), 'before-live': live };
      // First the old save is put aside, and only when that has worked is anything replaced.
      const put = async (docs) => {
        const t = Date.now();
        if (!keep((all) => { all.extra = { ...(all.extra || {}) }; for (const [n, v] of Object.entries(docs)) { if (DOCS.includes(n)) all[n] = v; else if (v) all.extra[n] = plain(v); else delete all.extra[n]; } if (stamped && all.meta) for (const n of Object.keys(docs)) if (DOCS.includes(n)) all.meta.t[n] = t; }) && !ref) throw new Error('full');
        if (ref) await Promise.all(Object.entries(docs).map(([n, v]) => withTimeout(v ? ref(n).set(plain(v), t) : ref(n).delete(), 15000)));
      };
      if (ref && !(await this.flush())) return false;
      const rev = `${Date.now().toString(36)}-${me}r`;
      const next = plain({ profile: { ...profile, rev }, games: { ...games, rev }, deck: { ...deck, rev } });
      try { await put(aside); } catch { return false; }
      try { await put({ ...(extra || {}), live: (extra && extra.live) || null, ...next }); } catch {
        try { await put({ ...old, live }); } catch { for (const d of DOCS) if (ref) push(d, { value: old[d] }); }
        return false;
      }
      Object.assign(data, next); for (const d of DOCS) revs[d] = rev;
      // Full games that belong to neither save are not needed any more.
      const used = new Set([...old.games.list, ...next.games.list].map((g) => g.id));
      keep((all) => { for (const n of Object.keys(all.extra || {})) if (n.startsWith('g-') && !used.has(n)) delete all.extra[n]; });
      return true;
    },
    // The save that the last replaceAll put aside, or null.
    async before() {
      const [profile, games, deck, live] = await Promise.all([...DOCS, 'live'].map((d) => this.getDoc(`before-${d}`).catch(() => null)));
      return profile && games && deck ? { profile, games, deck, extra: live ? { live } : {} } : null;
    },
    // Replaces what is saved on this device with a backup file's text. False if it is not a backup or there is no room.
    async importAll(text) {
      let parsed;
      try { parsed = JSON.parse(text); } catch { return false; }
      const save = check(parsed);
      return save ? this.replaceAll(save) : false;
    },
  };
}
