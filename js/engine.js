// Stockfish in a Web Worker, spoken to over UCI. Searches run one at a time, in order.
//
// The engine is bundled with this copy: the WebAssembly build first, and the plain JavaScript
// build for a browser or host where WebAssembly cannot load.

const BUILDS = [
  ['stockfish-19-wasm', 'vendor/stockfish-19-lite-single.js', 25000],
  ['stockfish-19-asm', 'vendor/stockfish-19-asm.js', 25000],
];

export class Engine {
  constructor(builds = BUILDS) {
    this.builds = builds;
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.kind = null;
    this.tried = Date.now();
    this.ready = this.start();
    this.ready.catch(() => {});
  }

  async start() {
    for (const [kind, url, wait] of this.builds) {
      try {
        await this.boot(url, wait);
        this.kind = kind;
        this.watch(url, wait);
        return kind;
      } catch {
        if (this.worker) this.worker.terminate();
        this.worker = null;
      }
    }
    throw new Error('The chess engine could not start in this browser.');
  }

  // If the engine dies in the middle of a session, the search in hand ends empty and a fresh engine is started,
  // so one bad moment does not leave the coach silent until the page is reloaded.
  watch(url, wait) {
    const worker = this.worker;
    worker.onerror = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (this.worker !== worker) return;
      for (const l of [...this.listeners]) l('bestmove (none)');
      try { worker.terminate(); } catch { /* already gone */ }
      this.revive(url, wait);
    };
  }

  revive(url, wait) {
    this.ready = this.boot(url, wait).then(() => { this.watch(url, wait); return this.kind; });
    this.ready.catch(() => {});
  }

  // Waits for a working engine. One whose restart failed is started again from the first build, at most every half minute.
  async running() {
    try { await this.ready; } catch (e) {
      if (Date.now() - this.tried < 30000) throw e;
      this.tried = Date.now();
      this.ready = this.start();
      await this.ready;
    }
  }

  // An engine that does not even answer "stop" is replaced. Its late answer must never be taken for the answer to the next question.
  replace() {
    const { worker } = this;
    this.listeners.clear();
    try { worker.onmessage = null; worker.onerror = null; worker.terminate(); } catch { /* already gone */ }
    const [, url, wait] = this.builds.find(([kind]) => kind === this.kind) || this.builds[0];
    this.revive(url, wait);
  }

  boot(url, wait = 25000) {
    return new Promise((resolve, reject) => {
      // An engine bundled with the page starts as an ordinary worker. One on a CDN is on another
      // origin, so a tiny local script pulls it in.
      const bundled = !/^https?:\/\//.test(url);
      const worker = bundled ? new Worker(url)
        : new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(url)});`], { type: 'text/javascript' })));
      this.worker = worker;
      const timer = setTimeout(() => reject(new Error('timeout')), wait);
      const onLine = (line) => {
        if (line !== 'uciok') return;
        clearTimeout(timer);
        this.listeners.delete(onLine);
        worker.onerror = null;
        resolve();
      };
      worker.onerror = (e) => { clearTimeout(timer); this.listeners.delete(onLine); reject(e); };
      worker.onmessage = (ev) => {
        const line = typeof ev.data === 'string' ? ev.data : '';
        for (const l of [...this.listeners]) l(line);
      };
      this.listeners.add(onLine);
      worker.postMessage('uci');
    });
  }

  send(cmd) { this.worker.postMessage(cmd); }

  // Resolves { bestmove, lines: [{ uci, score: {cp}|{mate}, pv: [uci...], depth }] } with scores for the side to move.
  search(fen, { movetime, depth, multipv = 1, searchmoves } = {}) {
    const job = async () => {
      await this.running();
      return new Promise((resolve) => {
        const slots = new Map();
        let done = false;
        const finish = (bestmove) => {
          if (done) return;
          done = true;
          clearTimeout(guard);
          this.listeners.delete(onLine);
          const seen = new Set();
          const lines = [...slots.values()]
            .sort((a, b) => b.depth - a.depth || a.slot - b.slot)
            .filter((l) => (seen.has(l.uci) ? false : (seen.add(l.uci), true)))
            .sort((a, b) => a.slot - b.slot);
          resolve({ bestmove: bestmove && bestmove !== '(none)' ? bestmove : null, lines });
        };
        const onLine = (line) => {
          if (line.startsWith('bestmove')) { finish(line.split(' ')[1]); return; }
          if (!line.startsWith('info') || !line.includes(' pv ')) return;
          const score = line.match(/ score (cp|mate) (-?\d+)/);
          if (!score) return;
          const slot = Number((line.match(/ multipv (\d+)/) || [])[1]) || 1;
          const pv = line.split(' pv ')[1].trim().split(/\s+/);
          slots.set(slot, {
            slot,
            uci: pv[0],
            pv,
            depth: Number((line.match(/ depth (\d+)/) || [])[1]) || 0,
            score: score[1] === 'mate' ? { mate: Number(score[2]) } : { cp: Number(score[2]) },
          });
        };
        const guard = setTimeout(() => { this.send('stop'); setTimeout(() => { if (!done) { finish(null); this.replace(); } }, 1500); }, (movetime || 3000) + 12000);
        this.listeners.add(onLine);
        this.send(`setoption name MultiPV value ${multipv}`);
        this.send(`position fen ${fen}`);
        let go = 'go';
        if (depth) go += ` depth ${depth}`;
        if (movetime) go += ` movetime ${movetime}`;
        if (!depth && !movetime) go += ' depth 10';
        if (searchmoves && searchmoves.length) go += ` searchmoves ${searchmoves.join(' ')}`;
        this.send(go);
      });
    };
    const p = this.queue.then(job, job);
    this.queue = p.catch(() => {});
    return p;
  }
}
