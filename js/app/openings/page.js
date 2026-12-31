// The openings library and the page of one opening.

import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import { Chess, Chessground } from '../../lib.js';
import { app } from '../core/state.js';
import { $, el, side, sleep } from '../core/util.js';
import { gameDoc, openReplay } from '../game/replay.js';
import { depthCard, exploreCard } from './depth-page.js';
import { startDepth } from './depth-run.js';
import { startOpening } from './learn.js';
import { startMini } from './mini.js';
import { startSurprise } from './surprise.js';
import { pageHead } from '../pages/home.js';
import { refreshChrome } from '../router.js';

// Every opening on one page. The learner says how he wants to go about it (master one, one for each situation, or
// a bit of all of them) and marks his go-to openings; the coach then takes them stage by stage.
let opFilter = 'all';     // which openings the library shows
let opWatch = null;       // draws a small board once it comes into view
let opAutoplay = null;    // the opening whose plan plays as soon as its page is open
let opTour = null;        // the plan being shown on the big board of an opening's page

const START_FEN = new Chess().fen();
const GROUP_TITLE = { w: T('As White'), e4: T('As Black, when they start with the king\'s pawn (1. e4)'), d4: T('As Black, when they start with the queen\'s pawn (1. d4)'), other: T('As Black, against everything else') };
const GROUP_SHORT = { w: T('White'), e4: T('Black vs 1. e4'), d4: T('Black vs 1. d4'), other: T('Black vs the rest') };
const LEVEL_NAME = [null, T('Easy to learn'), T('Some study'), T('A lot to learn')];
const KIND_NAME = { main: T('main line'), reply: T('their reply'), trap: T('trap') };
const MODES = [
  { id: 'one', title: T('Master one'), note: T('One opening until every reply is easy. Best if you have little time.') },
  { id: 'few', title: T('One for each situation'), note: T('One as White, one against 1. e4 and one against 1. d4. That covers nearly every game.') },
  { id: 'all', title: T('A bit of everything'), note: T('The plan and the main line of each opening, easiest first. Then pick what you like.') },
];

export const stageTitle = (op, st) => (st.type === 'plan' ? T('The plan: where your pieces go') : st.type === 'line' ? st.line.title : st.type === 'deep' ? T('Every reply: ready for half of all games up to move four') : st.type === 'surprise' ? T('They play something strange') : T('Two short games against an opponent'));
const firstMoves = (op) => { const l = op.lines.find((x) => x.kind === 'main'); const n = Math.max(op.side === 'w' ? 5 : 4, l.start + 1); return Course.lineMoves(l).slice(0, n); };
export const numberedText = (sans) => sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)).join(' ');
const fenOf = (sans) => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };
const meterBar = (part) => { const m = el('div', 'meter wide'); const i = el('i'); i.style.width = `${Math.round(part * 100)}%`; m.append(i); return m; };

export function runStage(op, st) {
  if (st.type === 'plan') { if (location.hash === `#opening-${op.id}`) showOpeningPlan(op); else { opAutoplay = op.id; location.hash = `opening-${op.id}`; } return; }
  if (st.type === 'line') { startOpening(op.id, { lib: true, lines: [st.line] }); return; }
  if (st.type === 'surprise') { startSurprise(op.id); return; }
  if (st.type === 'deep') { startDepth(op.id); return; }
  startMini(op.id);
}

// A stage of an opening is finished: it counts as today's opening work, and the next stage is one tap away.
export function stageDone() { Course.state(app.data.profile).openDay = Course.dayOf(Date.now()); app.store.save('profile'); refreshChrome(); }

export function afterOpening(op) {
  const next = Course.progress(op, app.data.profile).next;
  const acts = next ? [{ label: T`Next in this opening: ${stageTitle(op, next)}`, primary: true, fn: () => runStage(op, next) }] : [];
  acts.push({ label: T('Back to this opening'), primary: !next, fn: () => { location.hash = `opening-${op.id}`; } });
  return acts;
}

function smallOpeningBoard(op) {
  const node = el('div', 'op-thumb'); node.setAttribute('aria-hidden', 'true');
  node.draw = () => { app.opBoards.push(Chessground(node, { fen: fenOf(firstMoves(op)), orientation: side(op.side), viewOnly: true, coordinates: false, animation: { enabled: false }, highlight: { lastMove: false, check: false } })); };
  return node;
}

export function clearOpeningPage() {
  if (opWatch) opWatch.disconnect();
  opWatch = null; opTour = null;
  for (const b of app.opBoards) { try { b.destroy(); } catch { /* already gone */ } }
  app.opBoards = [];
}

function setOpeningMode(id) {
  const c = Course.choice(app.data.profile);
  c.mode = id;
  if (id === 'one' && c.picks.length > 1) c.picks = c.picks.slice(-1);
  app.store.save('profile'); renderOpenings(); refreshChrome();
}

function pickButton(op, redraw) {
  const on = Course.choice(app.data.profile).picks.includes(op.id);
  const b = el('button', 'small star', on ? T('\u2605 Your go-to') : T('\u2606 Make it my go-to'));
  b.setAttribute('aria-pressed', String(on));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!Course.choice(app.data.profile).mode) Course.choice(app.data.profile).mode = 'few';
    Course.togglePick(app.data.profile, op.id); app.store.save('profile'); refreshChrome(); redraw();
  });
  return b;
}

function openingCard(op) {
  const pr = Course.progress(op, app.data.profile);
  const card = el('div', 'op-card');
  const link = el('a', 'op-link'); link.href = `#opening-${op.id}`;
  const text = el('div', 'op-text');
  text.append(el('b', '', op.title), el('span', 'op-moves', numberedText(firstMoves(op))), el('span', `op-level l${op.level}`, LEVEL_NAME[op.level]));
  if (pr.done) text.append(meterBar(pr.part), el('span', 'tiny', pr.next ? T`${pr.done} of ${pr.all} done` : T('Mastered')));
  link.append(smallOpeningBoard(op), text);
  card.append(link, pickButton(op, renderOpenings));
  return card;
}

export function renderOpenings() {
  const view = $('view-openings'); const main = document.querySelector('main'); const top = main.scrollTop;
  clearOpeningPage(); view.replaceChildren();
  const c = Course.choice(app.data.profile);
  view.append(pageHead(T('Openings'), T`${Course.LIBRARY.length} openings. For each one: the plan, the main line, the traps, and training against every reply people play, up to move ten.`));

  const how = el('div', 'card');
  how.append(el('h2', '', c.mode ? T('How you are learning') : T('How do you want to learn?')));
  const modes = el('div', 'op-modes');
  for (const m of MODES) {
    const b = el('button', 'op-mode'); b.append(el('b', '', m.title), el('span', '', m.note));
    b.setAttribute('aria-pressed', String(c.mode === m.id));
    b.addEventListener('click', () => setOpeningMode(m.id));
    modes.append(b);
  }
  how.append(modes);
  if (c.mode && c.mode !== 'all') {
    const need = c.mode === 'one' ? (c.picks.length ? [] : ['any']) : ['w', 'e4', 'd4'].filter((g) => !c.picks.some((id) => Course.opening(id).group === g));
    if (need.length) how.append(el('p', '', need[0] === 'any' ? T('Now mark one opening below as your go-to.') : T`Still to choose: ${need.map((g) => GROUP_SHORT[g]).join(', ')}. Mark one below as your go-to.`));
  }
  if (c.mode) how.append(el('p', 'tiny', T('You can change this at any time. Nothing you have learned is lost.')));
  view.append(how);

  const next = Course.nextOpening(app.data.profile);
  if (next) {
    const hero = el('div', 'hero');
    hero.append(el('p', 'eyebrow', T('Next for you')), el('h1', '', next.op.title), el('p', '', stageTitle(next.op, next.stage)));
    const row = el('div', 'row'); const go = el('button', 'accent', T('Start')); go.id = 'op-go';
    go.addEventListener('click', () => runStage(next.op, next.stage)); row.append(go); hero.append(row); view.append(hero);
  }
  if (c.picks.length) {
    view.append(el('h2', 'op-head', T('Your go-to openings')));
    const grid = el('div', 'op-grid'); for (const id of c.picks) grid.append(openingCard(Course.opening(id))); view.append(grid);
  }

  const chips = el('div', 'op-chips');
  const FILTERS = [['all', T('All')], ['easy', T('Easy to learn')], ['calm', T('Calm')], ['solid', T('Solid')], ['attack', T('Attacking')]];
  for (const [id, label] of FILTERS) {
    const b = el('button', 'small', label); b.setAttribute('aria-pressed', String(opFilter === id));
    b.addEventListener('click', () => { opFilter = id; renderOpenings(); }); chips.append(b);
  }
  view.append(el('h2', 'op-head', T('All openings')), chips);
  for (const g of Course.GROUPS) {
    const ops = Course.LIBRARY.filter((o) => o.group === g && (opFilter === 'all' || (opFilter === 'easy' ? o.level === 1 : o.style.includes(opFilter)))).sort((a, b) => a.level - b.level);
    if (!ops.length) continue;
    view.append(el('h3', 'op-head', GROUP_TITLE[g]));
    const grid = el('div', 'op-grid'); for (const o of ops) grid.append(openingCard(o)); view.append(grid);
  }
  main.scrollTop = top;
  drawWhenSeen(view);
}

function drawWhenSeen(view) {
  const nodes = [...view.querySelectorAll('.op-thumb')];
  if (!('IntersectionObserver' in window)) { nodes.forEach((n) => n.draw()); return; }
  opWatch = new IntersectionObserver((seen) => { for (const s of seen) if (s.isIntersecting) { opWatch.unobserve(s.target); s.target.draw(); } }, { rootMargin: '300px' });
  nodes.forEach((n) => opWatch.observe(n));
}

const planShapes = (arrows) => arrows.split(' ').map((a) => ({ orig: a.slice(0, 2), dest: a.slice(2, 4), brush: 'green' }));

export function renderOpening(id) {
  const op = Course.opening(id); const view = $('view-openings');
  if (!op) { location.hash = 'openings'; return; }
  const main = document.querySelector('main');
  clearOpeningPage(); view.replaceChildren();
  const back = el('a', 'op-back', T('All openings')); back.href = '#openings';
  const pr = Course.progress(op, app.data.profile);
  view.append(back, pageHead(op.title, op.why));

  const plan = el('div', 'card op-plan');
  const board = el('div', 'op-board'); board.setAttribute('role', 'img'); board.setAttribute('aria-label', T('The plan on the board'));
  const steps = el('div', 'op-steps');
  steps.append(el('h2', '', T('The plan')));
  op.plan.forEach(([text], i) => { const b = el('button', 'op-step'); b.append(el('span', 'n', String(i + 1)), el('span', '', text)); b.addEventListener('click', () => { opTour = null; planFrame(op, i); }); steps.append(b); });
  const end = el('button', 'op-step'); end.append(el('span', 'n', '\u2691'), el('span', '', T('Where you are heading: your pieces after the main line.'))); end.addEventListener('click', () => { opTour = null; planFrame(op, -1); }); steps.append(end);
  const row = el('div', 'row'); const show = el('button', 'primary', T('Show me the plan')); show.addEventListener('click', () => showOpeningPlan(op));
  row.append(show, pickButton(op, () => renderOpening(id))); steps.append(row);
  plan.append(board, steps); view.append(plan);
  view.append(Object.assign(el('div', 'card'), {}));
  view.lastChild.append(el('h2', '', T('And then?')), el('p', '', op.next));

  view.append(depthCard(op), exploreCard(op));

  const list = el('div', 'card');
  list.append(el('h2', '', T('Your way through it')), meterBar(pr.part));
  for (const st of Course.stagesOf(op, app.data.profile)) {
    const now = pr.next && st.type === pr.next.type && st.line === pr.next.line;
    const r = el('div', `course-row ${st.done ? 'done' : now ? 'now' : ''}`);
    const name = el('span', 'name', stageTitle(op, st));
    if (st.type === 'line') name.append(el('span', `gap k-${st.line.kind}`, KIND_NAME[st.line.kind]));
    r.append(el('span', 'tick', st.done ? '\u2713' : now ? '\u25B6' : '\u25CB'), name);
    const go = el('button', now ? 'small primary' : 'small', st.done ? T('Again') : T('Start')); go.addEventListener('click', () => runStage(op, st));
    go.style.marginInlineStart = 'auto'; r.append(go); list.append(r);
  }
  view.append(list);
  const mine = el('div', 'card'); mine.append(el('h2', '', T('Your own games')), el('p', 'tiny', T('Looking through your games\u2026'))); view.append(mine);
  fillOwnGames(op, mine);
  main.scrollTop = 0;
  app.opBoards.push(Chessground(board, { fen: START_FEN, orientation: side(op.side), viewOnly: true, coordinates: true, animation: { enabled: true, duration: 250 }, highlight: { lastMove: false, check: false }, drawable: { enabled: false, visible: true, autoShapes: [] } }));
  planFrame(op, 0);
  if (opAutoplay === op.id) showOpeningPlan(op);
  opAutoplay = null;
}

function planFrame(op, i) {
  const cgp = app.opBoards[0]; if (!cgp) return;
  const main = op.lines.find((l) => l.kind === 'main');
  cgp.set({ fen: i < 0 ? fenOf(Course.lineMoves(main)) : START_FEN }); cgp.setAutoShapes(i < 0 ? [] : planShapes(op.plan[i][1]));
  const at = i < 0 ? op.plan.length : i;
  document.querySelectorAll('.op-step').forEach((b, k) => b.setAttribute('aria-current', String(k === at)));
}

async function showOpeningPlan(op) {
  const token = {}; opTour = token;
  const node = document.querySelector('.op-board'); if (node) node.scrollIntoView({ block: 'nearest' });
  for (const i of [...op.plan.keys(), -1]) {
    planFrame(op, i);
    await sleep(2600 * app.demoPace);
    if (opTour !== token) return;
  }
  opTour = null;
  const c = Course.state(app.data.profile); c.planSeen = c.planSeen || {};
  if (!c.planSeen[op.id]) { c.planSeen[op.id] = true; stageDone(); if (location.hash === `#opening-${op.id}`) { const y = document.querySelector('main').scrollTop; renderOpening(op.id); document.querySelector('main').scrollTop = y; planFrame(op, -1); } }
}

// The learner's own games that went into this opening, and where each of them left it.
async function fillOwnGames(op, card) {
  const picks = Course.choice(app.data.profile).picks;
  const recent = app.data.games.list.filter((g) => ['game', 'free', 'import'].includes(g.kind)).slice(-24).reverse();
  const docs = await Promise.all(recent.map((g) => gameDoc(g.id).catch(() => null)));
  if (!card.isConnected) return;
  const rows = [];
  docs.forEach((d, i) => {
    if (!d || !Array.isArray(d.moves) || d.startFen !== START_FEN) return;
    const t = Course.trace(d.moves, d.human, [op.id, ...picks]);
    if (t && t.op.id === op.id) rows.push({ id: recent[i].id, d, t });
  });
  card.replaceChildren(el('h2', '', T('Your own games')));
  if (!rows.length) { card.append(el('p', '', T('None of your recent games went into this opening yet. Play one, or bring in your games from the Games page, and I will show where it left your lines.'))); return; }
  for (const { id, d, t } of rows.slice(0, 6)) {
    const r = el('div', 'op-game');
    r.append(el('b', '', T`Against ${d.botName || T('an opponent')}`), el('p', '', leftText(t)));
    const b = el('button', 'small', T('Show me')); b.addEventListener('click', () => openReplay(id, Math.min(t.ply + 1, d.moves.length))); r.append(b); card.append(r);
  }
}

function leftText(t) {
  const no = `${Math.floor(t.ply / 2) + 1}${t.ply % 2 ? '...' : '.'}`;
  if (t.left === 'you') return T`You left your lines with ${no} ${t.played}. The line plays ${t.book[0].san}: ${t.book[0].note}`;
  if (t.left === 'them') return T`They left your lines first, with ${no} ${t.played}. From there your plan and the three questions decide.`;
  return T('You followed the line to its end.');
}
