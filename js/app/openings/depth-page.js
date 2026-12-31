// Openings in depth on the opening's page: progress, and "What if they play...?".

import * as Depth from '../../depth.js';
import { figurine, lang, t as T } from '../../i18n.js';
import { Chess, Chessground } from '../../lib.js';
import { destsOf } from '../board/board.js';
import { moveSound } from '../core/sound.js';
import { app } from '../core/state.js';
import { LOCALE, el, side, sleep } from '../core/util.js';
import { depthWhy, startDepth } from './depth-run.js';
import { numberedText } from './page.js';

// How far he is, move by move, and the way into the training.
export function depthCard(op) {
  const card = el('div', 'card deep-card'); card.append(el('h2', '', T('Every reply, to move ten')), el('p', 'tiny', T('Fetching the replies')));
  Depth.load(op.id).then((tree) => {
    if (!card.isConnected) return;
    const st = Depth.state(app.data.profile, op.id); const c = Depth.count(tree, st);
    const go = el('button', 'accent', c.met ? T('Go on training') : T('Start training')); go.id = 'deep-go'; go.addEventListener('click', () => startDepth(op.id));
    const bars = el('div', 'deep-bars'); bars.setAttribute('role', 'img');
    const rows = Depth.cover(tree, st);
    bars.setAttribute('aria-label', T`You know ${c.known} of ${c.all} positions`);
    for (const r of rows) {
      const b = el('div', 'deep-bar'); const t = el('div', 't'); const has = el('i', 'has'); const can = el('i', 'can');
      has.style.height = `${Math.round(r.has * 100)}%`; can.style.height = `${Math.round(r.can * 100)}%`; t.append(has, can);
      b.append(t, el('span', '', String(r.move))); bars.append(b);
    }
    card.replaceChildren(el('h2', '', T('Every reply, to move ten')),
      el('p', '', T`Counted in ${tree.games.toLocaleString(LOCALE)} real games of ordinary players: ${c.all} positions, with an answer to each.`),
      el('div', 'deep-know', ''), bars,
      el('p', 'tiny', T('Move by move: grey is the share of games I have an answer ready for, green is what you know by heart. Beyond the grey I still play on to move ten, and any good move counts.')), go);
    card.querySelector('.deep-know').append(el('b', '', String(c.known)), el('span', '', T`of ${c.all} positions known`));
  }).catch(() => { if (card.isConnected) card.lastChild.textContent = T('This page did not load. Check your connection and try again.'); });
  return card;
}

const moveText = (x) => (lang === 'en' ? x : figurine(x)); // letters for the pieces in English, pictures elsewhere, as in the coach's sentences
// "What if they play...?" Their replies with how often they come, his answer to each, and any other move by moving their pieces.
export function exploreCard(op) {
  const card = el('div', 'card op-plan deep-ask'); const node = el('div', 'op-board'); const box = el('div', 'op-steps');
  box.append(el('h2', '', T('What if they play\u2026?')), el('p', 'tiny', T('Fetching the replies')));
  card.append(node, box);
  const mine = op.side; const theirs = mine === 'w' ? 'b' : 'w';
  let tree = null; let board = null; let sans = []; let run = 0; let words = [];
  const pos = () => { const c = new Chess(); for (const s of sans) c.move(s); return c; };
  const show = (arrows = []) => {
    const c = pos(); const h = c.history({ verbose: true }); const last = h[h.length - 1];
    board.set({ fen: c.fen(), turnColor: side(c.turn()), check: c.isCheck(), lastMove: last ? [last.from, last.to] : undefined, movable: { free: false, color: c.turn() === theirs ? side(theirs) : undefined, dests: c.turn() === theirs ? destsOf(c) : new Map() } });
    board.setAutoShapes(arrows);
  };
  const draw = (busy = false) => {
    const here = Depth.find(tree, sans); const next = here ? here.next : [];
    const st = Depth.state(app.data.profile, op.id);
    const list = el('div', 'deep-list');
    for (const m of next.slice(0, 9)) {
      const q = tree.pos[m.to]; const b = el('button', 'deep-row'); b.disabled = busy;
      b.append(el('b', 'mv', moveText(m.san)), el('span', 'share', m.share >= 0.01 ? `${Math.round(m.share * 100)}%` : '<1%'), el('span', 'ans', T`you: ${q.a}`), el('span', `tick${Depth.known(st, q) ? ' ok' : ''}`, Depth.known(st, q) ? '\u2713' : ''));
      b.addEventListener('click', () => ask(m.san)); list.append(b);
    }
    const row = el('div', 'row');
    const back = el('button', 'small', T('Back')); back.disabled = busy || sans.length <= tree.root.length; back.addEventListener('click', () => { run += 1; sans = sans.slice(0, Math.max(tree.root.length, sans.length - (pos().turn() === theirs ? 2 : 1))); words = []; show(); draw(); });
    const fresh = el('button', 'small', T('From the start')); fresh.disabled = back.disabled; fresh.addEventListener('click', () => { run += 1; sans = tree.root.slice(); words = []; show(); draw(); });
    const train = el('button', 'small primary', T('Train from here')); train.disabled = busy || !here || !next.length; train.addEventListener('click', () => startDepth(op.id, { under: sans.slice() }));
    row.append(back, fresh, train);
    box.replaceChildren(el('h2', '', T('What if they play\u2026?')), el('p', 'deep-line', moveText(numberedText(sans)) || T('The start')), ...words.map((w) => el('p', '', w)),
      list, el('p', 'tiny', next.length ? T('Tap a reply, or move one of their pieces to ask about any other move.') : T('Nothing counted from here on. Move one of their pieces to ask about any move.')), row);
  };
  const ask = async (san) => {
    const mineRun = ++run; const here = Depth.find(tree, sans); const m = here ? here.next.find((x) => x.san === san) : null; const before = pos();
    const f1 = before.move(san); const fen = before.fen(); sans = [...sans, f1.san]; words = [];
    show([{ orig: f1.from, dest: f1.to, brush: 'paleBlue' }]); draw(true); moveSound(f1, false);
    let a = m ? tree.pos[m.to].a : null;
    if (!a && !before.isGameOver()) { words = [T('Looking for a good answer\u2026')]; draw(true); try { const u = (await app.engine.search(fen, { depth: 14 })).lines[0].uci; a = new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { a = null; } } else await sleep(500);
    if (mineRun !== run || !card.isConnected) return;
    if (!a) {
      const over = before.isGameOver();
      words = [over ? (before.isCheckmate() ? T('That is checkmate.') : T('That is a draw.')) : T('The engine did not answer. Try again.')];
      if (!over) sans = sans.slice(0, -1);
      show(); draw(); return;
    }
    const y = depthWhy({ op, fen, sans }, a); sans = [...sans, y.m.san]; moveSound(y.m, true);
    words = [m ? Depth.often(m.share) : here && here.next.length ? T('Hardly anyone plays this.') : T('This move was not counted.'), T`Your answer: ${y.m.san}. ${y.lines[0]}`];
    show([{ orig: y.m.from, dest: y.m.to, brush: 'green' }]); draw();
  };
  Depth.load(op.id).then((t) => {
    if (!card.isConnected) return;
    tree = t; sans = tree.root.slice();
    board = Chessground(node, { orientation: side(mine), coordinates: true, animation: { enabled: true, duration: 220 }, premovable: { enabled: false }, drawable: { enabled: false, visible: true }, movable: { free: false, showDests: true, events: { after: (from, to) => { const c = pos(); let mv; try { mv = c.move({ from, to, promotion: 'q' }); } catch { show(); return; } ask(mv.san); } } } });
    app.opBoards.push(board); show(); draw();
  }).catch(() => { if (card.isConnected) box.lastChild.textContent = T('This page did not load. Check your connection and try again.'); });
  return card;
}
