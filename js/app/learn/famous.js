// Famous games: find the master's move.

import { moveFacts } from '../../analysis.js';
import { t as T } from '../../i18n.js';
import { setStatus, syncBoard } from '../board/board.js';
import { endTell } from '../board/demo.js';
import { clearLog, lock, say, setShapes } from '../coach/log.js';
import { glow, sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, el, side } from '../core/util.js';
import { beginBoard } from './arena-run.js';
import { exitReview } from './review-answer.js';
import { pageHead } from '../pages/home.js';

let gamesDoc = null;
const getGames = () => gamesDoc || (gamesDoc = import('../../games.js').then((m) => m.GAMES).catch((e) => { gamesDoc = null; throw e; }));

async function startFamous(id) {
  const all = await getGames();
  const game = all.find((g) => g.id === id);
  const r = await beginBoard('famous');
  r.card = { famous: game, fen: r.chess.fen() }; r.game = game; r.sans = game.line.split(' '); r.at = 0; r.clean = 0; r.you = game.you; r.playing = false;
  app.orientation = side(r.you); syncBoard();
  $('top-name').textContent = game.title;
  famousStatus(r);
  say({ title: game.title, lines: [`${game.who}. ${game.where}.`, game.about], actions: [{ label: T('Start'), primary: true, fn: (b, row) => { lock(row); famousRun(r); } }] });
}
const famousStatus = (r) => setStatus(r.at ? T`Move ${Math.ceil(r.at / 2)} of ${Math.ceil(r.sans.length / 2)}` : r.you === 'w' ? T('You are White') : T('You are Black'));

// Plays on until something is worth saying or it is his turn to find the move.
export function famousRun(r) {
  if (r !== app.review || r.over) return;
  clearTimeout(r.timer); r.timer = null; // never two runs at once
  const { notes, asks } = r.game;
  const ask = asks.find((a) => a.at === r.at);
  if (notes[r.at] && r.told !== r.at) {
    r.told = r.at;
    clearLog();
    say({ title: famousLabel(r), lines: [notes[r.at]], actions: ask ? undefined : [{ label: T('Go on'), primary: true, fn: (b, row) => { lock(row); famousRun(r); } }] });
    if (!ask) return;
  }
  if (ask) { famousAsk(r, ask); return; }
  if (r.at >= r.sans.length) { famousEnd(r); return; }
  r.timer = setTimeout(() => { r.timer = null; if (r !== app.review || !r.done) return; if (app.demo) { endTell(true); syncBoard(); } famousPlay(r); famousRun(r); }, r.at < 8 ? 520 : 760);
}
const famousLabel = (r) => { const i = r.at - 1; return i < 0 ? r.game.title : T`After ${`${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'} ${r.sans[i]}`}`; };
export function famousPlay(r) {
  const m = r.chess.move(r.sans[r.at]);
  r.at += 1;
  setShapes([], []); syncBoard(); famousStatus(r);
  sound(m.captured ? 'capture' : 'move');
  return m;
}
function famousAsk(r, ask) {
  r.ask = ask; r.attempts = 0; r.hintRung = 0; r.done = false; r.card.fen = r.chess.fen();
  r.asked = {
    hint: () => { r.hintRung = 1; say({ tone: 'hint', title: T('Hint'), lines: [ask.hint] }); },
    reveal: () => famousFound(r, false),
  };
  syncBoard();
  if (r.told !== r.at) clearLog();
  say({ tone: 'quiz', title: T('Your move'), lines: [T('What did the master play here?')] });
}
export function onFamousMove(r, mv) {
  const facts = moveFacts(r.chess.fen(), mv);
  if (!facts) { syncBoard(); return; }
  const want = r.sans[r.at];
  const bare = (s) => s.replace(/[+#]/g, '');
  if (bare(facts.san) === bare(want)) { glow('good'); famousFound(r, r.attempts === 0 && !r.hintRung, true); return; }
  syncBoard();
  if ([...r.ask.also, ...(r.ask.weaker || [])].some((s) => bare(s) === bare(facts.san))) {
    say(r.ask.weaker && r.ask.weaker.some((s) => bare(s) === bare(facts.san)) ? { tone: 'hint', title: T`${facts.san} is good too`, lines: [T('But there is something stronger. Find it.')] } : { tone: 'good', title: T`${facts.san} is just as good`, lines: [T('In the game it went another way. Find that one too.')] });
    return;
  }
  sound('wrong');
  r.attempts += 1;
  if (r.attempts >= 3) { famousFound(r, false); return; }
  say({ tone: 'bad', title: T`Not ${facts.san}`, lines: [r.attempts === 1 ? r.ask.hint : T('One more try, then I show it.')] });
}
export function famousFound(r, alone, played = false) {
  const { why } = r.ask;
  r.done = true; r.asked = null;
  if (alone) { r.clean += 1; }
  const m = famousPlay(r);
  if (r.at > r.game.asks[r.game.asks.length - 1].at) famousSave(r);
  clearLog();
  say({ tone: played ? 'good' : 'hint', title: played ? T`Right: ${m.san}` : T`The move was ${m.san}`, lines: [why], shapes: [{ orig: m.from, dest: m.to, brush: 'green' }], actions: [{ label: T('Go on'), primary: true, fn: (b, row) => { lock(row); famousRun(r); } }] });
}
function famousSave(r) {
  const p = app.data.profile.famous || (app.data.profile.famous = {});
  p[r.game.id] = Math.max(p[r.game.id] || 0, r.clean + 1); // stored plus one, so that zero found still counts as seen
  app.store.save('profile');
}
function famousEnd(r) {
  r.over = true;
  const of = r.game.asks.length;
  famousSave(r); clearLog();
  sound('win');
  setStatus(T('The end'));
  say({ tone: 'good', title: r.chess.isCheckmate() ? T('Checkmate') : T('The other side gave up'), lines: [T`You found ${r.clean} of ${of} on your own.`], rule: r.game.lesson, actions: [{ label: T('Play it again'), fn: () => startFamous(r.game.id) }, { label: T('More games'), primary: true, fn: () => { exitReview(false); location.hash = 'famous'; } }] });
}

let famousDraw = 0;
export async function renderFamous() {
  const me = ++famousDraw;
  const view = $('view-puzzles');
  const back = el('button', 'link back-link', T('Back to the puzzles')); back.addEventListener('click', () => { location.hash = 'puzzles'; });
  view.replaceChildren(back, pageHead(T('Famous games'), T('Sit in the winner\u2019s chair. The game plays itself; at the big moments the move is yours.')));
  let all;
  try { all = await getGames(); } catch { if (me === famousDraw) view.append(el('p', '', T('This page did not load. Check your connection and try again.'))); return; }
  if (me !== famousDraw || location.hash !== '#famous') return;
  const seen = app.data.profile.famous || {};
  for (const [band, name] of [[1, T('Start here')], [2, T('Next')], [3, T('Wild')], [4, T('Deep')]]) {
    const card = el('div', 'card'); card.append(el('h3', '', name));
    const rows = el('div', 'famous-rows');
    for (const g of all.filter((x) => x.band === band)) {
      const b = el('button', 'famous-row'); b.dataset.game = g.id;
      const text = el('span'); text.append(el('b', '', g.title), el('span', 'tiny', `${g.who}, ${g.where}`));
      b.append(text, el('span', `st${seen[g.id] ? ' ok' : ''}`, seen[g.id] ? T`${seen[g.id] - 1} of ${g.asks.length}` : T`${g.asks.length} moves to find`));
      b.addEventListener('click', () => startFamous(g.id));
      rows.append(b);
    }
    card.append(rows); view.append(card);
  }
  document.querySelector('main').scrollTop = 0;
}
