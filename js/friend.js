// Playing a friend through an invite link. The two browsers talk to each other directly (WebRTC); a small public
// service (PeerJS) only introduces them. The library is bundled with the standalone copies; inside Claude a page
// may not contact other sites, so this is not offered there.

let loading = null;
function library() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  if (!loading) {
    loading = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'vendor/peerjs.min.js';
      s.onload = () => (globalThis.Peer ? ok(globalThis.Peer) : no(new Error('library')));
      s.onerror = () => { loading = null; no(new Error('library')); };
      document.head.append(s);
    });
  }
  return loading;
}

// The introduction service: the public one, unless the site's settings name another (SITE_CONFIG.peer).
const options = () => {
  const c = globalThis.SITE_CONFIG && globalThis.SITE_CONFIG.peer;
  return c && c.host ? { host: c.host, port: c.port, path: c.path || '/', secure: Boolean(c.secure) } : {};
};
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const code = () => `ct${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => LETTERS[b % LETTERS.length]).join('')}`;

export const linkFor = (id) => `${location.origin}${location.pathname}#join=${id}`;
export const cleanName = (x) => String(x == null ? '' : x).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);

// Opens a table and waits for one friend. onGuest(conn, hello) is called once, when they arrive.
export async function host(onGuest) {
  const Peer = await library();
  const peer = new Peer(code(), options());
  let taken = false;
  return new Promise((resolve, reject) => {
    peer.on('open', (id) => resolve({ id, close: () => { try { peer.destroy(); } catch { /* gone already */ } } }));
    peer.on('error', (e) => reject(e));
    peer.on('connection', (conn) => {
      conn.on('data', (m) => {
        if (!m || m.t !== 'hello') return;
        if (taken) { conn.close(); return; }
        taken = true;
        onGuest(conn, m);
      });
    });
  });
}

// Sits down at a friend's table. Resolves with the connection once it is open.
export async function join(id) {
  const Peer = await library();
  const peer = new Peer(options());
  return new Promise((resolve, reject) => {
    let done = false;
    const fail = (e) => { if (done) return; done = true; try { peer.destroy(); } catch { /* gone already */ } reject(e); };
    peer.on('error', fail);
    peer.on('open', () => {
      const conn = peer.connect(String(id), { reliable: true });
      conn.on('open', () => { done = true; resolve(conn); });
      conn.on('error', fail);
    });
    setTimeout(() => fail(new Error('timeout')), 20000);
  });
}

// Finding an opponent among whoever else is looking right now, with no server of our own. One player waits at a
// seat everybody knows; the next to arrive finds the seat taken, asks its holder where to meet, and the two
// connect privately. No names are exchanged. onPair(conn, role, start) is called once: as 'host' the caller
// sends the start message; as 'guest' it receives the one that came. Returns { stop } to give up looking.
const SEAT = 'ct-open-table-1';
export async function seek(onPair, onState) {
  const Peer = await library();
  const me = new Peer(code(), options());
  await new Promise((ok, no) => { me.on('open', ok); me.on('error', no); });
  let stopped = false; let paired = false; let seat = null; let timer = null;
  const leaveSeat = () => { try { if (seat) seat.destroy(); } catch { /* gone already */ } seat = null; };
  me.on('connection', (conn) => {
    conn.on('data', (m) => {
      if (!m || m.t !== 'hello') return;
      if (paired || stopped) { conn.close(); return; }
      paired = true; clearTimeout(timer); leaveSeat();
      onPair(conn, 'host', null);
    });
  });
  const attempt = () => {
    if (stopped || paired) return;
    seat = new Peer(SEAT, options());
    seat.on('open', () => { // the seat was free: wait here
      if (onState) onState('waiting');
      seat.on('connection', (c) => { c.on('data', (m) => { if (m && m.t === 'seek' && !paired && !stopped) c.send({ t: 'meet', id: me.id }); }); });
    });
    seat.on('error', (e) => {
      leaveSeat();
      if (stopped || paired) return;
      if (!e || e.type !== 'unavailable-id') { timer = setTimeout(attempt, 3000); return; }
      // Somebody is waiting: ask where to meet, go there, and wait for their start.
      const ask = me.connect(SEAT, { reliable: true });
      let going = false;
      ask.on('open', () => ask.send({ t: 'seek' }));
      ask.on('data', (m) => {
        if (going || !m || m.t !== 'meet' || typeof m.id !== 'string') return;
        going = true;
        const conn = me.connect(m.id, { reliable: true });
        conn.on('open', () => conn.send({ t: 'hello' }));
        conn.on('data', (s) => {
          if (paired || stopped || !s || s.t !== 'start') return;
          paired = true; clearTimeout(timer);
          try { ask.close(); } catch { /* closed */ }
          onPair(conn, 'guest', s);
        });
      });
      // No start in time: the seat was stale, or another player got there first. Look again.
      timer = setTimeout(() => { if (!paired && !stopped) { try { ask.close(); } catch { /* closed */ } attempt(); } }, 7000);
    });
  };
  attempt();
  return { stop: () => { if (paired) return; stopped = true; clearTimeout(timer); leaveSeat(); try { me.destroy(); } catch { /* gone already */ } } };
}
