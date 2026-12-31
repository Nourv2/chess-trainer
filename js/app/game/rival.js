// Another person as the opponent: on this device or through a link.

import * as Friend from '../../friend.js';
import { t as T } from '../../i18n.js';
import { say } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, STANDALONE } from '../core/util.js';
import { endGame } from './end.js';
import { newGame } from './loop.js';
import { exitReplay } from './replay.js';
import { exitReview } from '../learn/review-answer.js';
import { showView } from '../router.js';

// On this device (their moves are made on the same board) or a friend reached by an invite link (their moves
// arrive over a direct connection). The coach gives no help while such a game runs: it would not be fair to the
// other player. Afterwards the game is reviewed like any other.

export function localRival(name) {
  const r = { kind: 'local', name, take: null };
  r.next = () => new Promise((done) => { r.take = (mv) => { r.take = null; done(mv); }; });
  r.stop = () => { if (r.take) { const t = r.take; r.take = null; t(null); } };
  return r;
}

export function startRival(rival, color) {
  if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
  location.hash = 'play';
  showView('board');
  newGame({ botIndex: 0, color, free: true, rival });
  say({ tone: 'info', title: T`You are playing ${rival.name}`, lines: [rival.kind === 'local'
    ? T('You move the white pieces, they move the black ones, on this board. I stay silent until the game is over, then we go through it.')
    : T`You have ${app.game.human === 'w' ? T('White') : T('Black')}. I stay silent until the game is over, then we go through it.`] });
}

function startRemote(conn, color, name) {
  const queue = []; let waiter = null; let gone = false;
  const rival = {
    kind: 'remote', name,
    next: () => new Promise((done) => { if (queue.length) done(queue.shift()); else if (gone) done(null); else waiter = done; }),
    sent: (uci) => { try { conn.send({ t: 'move', uci }); } catch { /* the close handler ends the game */ } },
    ended: (opts) => { try { if (opts && opts.resigned) conn.send({ t: 'resign' }); } catch { /* gone already */ } },
    stop: () => { if (waiter) { const w = waiter; waiter = null; w(null); } },
  };
  // Each side says it is still there every few seconds; a side that falls silent, or says goodbye, has left.
  let heard = Date.now();
  const leave = () => { gone = true; if (app.game && app.game.rival === rival && !app.game.over) endGame(app.game, { left: true }); };
  const beat = setInterval(() => {
    if (!app.game || app.game.rival !== rival || app.game.over) { clearInterval(beat); return; }
    try { conn.send({ t: 'here' }); } catch { /* closing */ }
    if (Date.now() - heard > 20000) { clearInterval(beat); leave(); }
  }, 4000);
  window.addEventListener('pagehide', () => { try { conn.send({ t: 'bye' }); } catch { /* gone already */ } });
  conn.on('data', (m) => {
    heard = Date.now();
    if (!m || typeof m !== 'object') return;
    if (m.t === 'bye') { leave(); return; }
    if (m.t === 'move' && typeof m.uci === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m.uci)) { if (waiter) { const w = waiter; waiter = null; w(m.uci); } else queue.push(m.uci); }
    else if (m.t === 'resign' && app.game && app.game.rival === rival && !app.game.over) endGame(app.game, { theyResigned: true });
  });
  conn.on('close', leave);
  startRival(rival, color);
}

let table = null; // an invite that is open and waiting for the friend
let seeking = null; // looking for any opponent who is also looking
function stopSeeking() {
  if (seeking) { seeking.stop(); seeking = null; }
  $('seek-stop').hidden = true; $('rival-seek').disabled = false; $('seek-state').textContent = '';
}
export function openRival() {
  $('modal').hidden = true;
  $('rival-me').value = app.data.profile.settings.playerName || '';
  $('rival-online').hidden = !STANDALONE;
  $('rival-link').hidden = true;
  $('rival-state').textContent = '';
  $('rival-modal').hidden = false;
}
function closeRival() {
  $('rival-modal').hidden = true;
  stopSeeking();
  if (table) { table.close(); table = null; }
}
const myName = () => {
  const n = Friend.cleanName($('rival-me').value);
  if (n !== (app.data.profile.settings.playerName || '')) { app.data.profile.settings.playerName = n; app.store.save('profile'); }
  return n;
};
export function wireRival() {
  $('rival-cancel').addEventListener('click', closeRival);
  $('rival-modal').addEventListener('click', (e) => { if (e.target === $('rival-modal')) closeRival(); });
  $('pick-person').addEventListener('click', openRival);
  $('rival-here').addEventListener('click', () => {
    myName();
    $('rival-modal').hidden = true;
    startRival(localRival(Friend.cleanName($('rival-them').value) || T('Player 2')), 'w');
  });
  $('rival-invite').addEventListener('click', async () => {
    const state = $('rival-state');
    const me = myName() || T('Your friend');
    const pick = $('rival-color').value;
    $('rival-link').hidden = false; $('rival-url').value = '';
    state.textContent = T('Opening a table...');
    if (table) { table.close(); table = null; }
    try {
      table = await Friend.host((conn, hello) => {
        const mine = pick === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : pick;
        conn.send({ t: 'start', color: mine === 'w' ? 'b' : 'w', name: me });
        table = null; // the table stays open: the game runs through it
        $('rival-modal').hidden = true;
        startRemote(conn, mine, Friend.cleanName(hello.name) || T('Your friend'));
      });
      $('rival-url').value = Friend.linkFor(table.id);
      state.textContent = T('Send this link to your friend. The game starts when they open it. Keep this page open until then.');
    } catch {
      state.textContent = T('The table could not be opened. Check your connection and try again.');
    }
  });
  $('rival-seek').addEventListener('click', async () => {
    if (seeking) return;
    myName();
    const st = $('seek-state');
    st.textContent = T('Looking for someone who wants a game...');
    $('seek-stop').hidden = false; $('rival-seek').disabled = true;
    try {
      seeking = await Friend.seek((conn, role, start) => {
        seeking = null; $('seek-stop').hidden = true; $('rival-seek').disabled = false; st.textContent = '';
        $('rival-modal').hidden = true;
        if (role === 'host') {
          const mine = Math.random() < 0.5 ? 'w' : 'b';
          conn.send({ t: 'start', color: mine === 'w' ? 'b' : 'w' });
          startRemote(conn, mine, T('Opponent'));
        } else startRemote(conn, start.color === 'b' ? 'b' : 'w', T('Opponent'));
      }, (state) => { if (state === 'waiting') st.textContent = T('Nobody else is looking right now. The game starts as soon as someone arrives. Keep this open.'); });
    } catch {
      st.textContent = T('The online service could not be reached. Check your connection and try again.');
      $('seek-stop').hidden = true; $('rival-seek').disabled = false;
    }
  });
  $('seek-stop').addEventListener('click', stopSeeking);
  $('rival-copy').addEventListener('click', async () => {
    const url = $('rival-url').value;
    if (!url) return;
    try { await navigator.clipboard.writeText(url); $('rival-state').textContent = T('Copied. Send it to your friend, and keep this page open.'); }
    catch { $('rival-url').select(); $('rival-state').textContent = T('Select the link and copy it.'); }
  });
}

// The other end: someone opened an invite link.
export async function joinFriend(id) {
  location.hash = 'play';
  showView('board');
  const box = say({ title: T('Joining your friend\'s game'), lines: [T('Connecting...')] });
  try {
    const conn = await Friend.join(id);
    let started = false;
    conn.on('data', (m) => {
      if (started || !m || m.t !== 'start') return;
      started = true;
      box.remove();
      startRemote(conn, m.color === 'b' ? 'b' : 'w', Friend.cleanName(m.name) || T('Your friend'));
    });
    conn.send({ t: 'hello', name: app.data.profile.settings.playerName || '' });
  } catch {
    box.remove();
    say({ tone: 'bad', title: T('That invite is not open any more'), lines: [T('Ask your friend for a new link. They need to keep their page open until you arrive.')], actions: [{ label: T('Back to home'), fn: () => { location.hash = 'home'; } }] });
  }
}
