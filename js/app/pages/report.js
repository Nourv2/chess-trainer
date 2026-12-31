// The report on finished games.

import { t as T } from '../../i18n.js';
import { Chessground } from '../../lib.js';
import * as Report from '../../report.js';
import { mountReplay, present, talkNow } from '../coach/game-talk.js';
import { clearLog, say } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, LOCALE, el, side } from '../core/util.js';
import { gameDoc, openReplay, seek, showStep } from '../game/replay.js';
import { exitReview } from '../learn/review-answer.js';
import { startReview } from '../learn/review.js';
import { showView } from '../router.js';

let reportBoards = [];  // its small boards

export async function openReport(ids) {
  const details = (await Promise.all(ids.slice(-8).map((id) => gameDoc(id).catch(() => null)))).filter((d) => d && Array.isArray(d.moves) && d.startFen);
  if (!details.length) { say({ tone: 'bad', lines: [T('That game could not be loaded.')] }); return; }
  app.reportIds = details.map((d) => d.id);
  const reports = details.map((d) => Report.gameReport({ ...d, notes: d.notes || {} }, app.data.games.list.find((g) => g.id === d.id) || {}));
  if (location.hash !== '#report') location.hash = 'report';
  for (const a of document.querySelectorAll('.tabs a')) a.classList.remove('on');
  showView('report');
  renderReport(reports);
  window.scrollTo(0, 0);
}

function renderReport(reports) {
  for (const b of reportBoards) { try { b.destroy(); } catch { /* already gone */ } }
  reportBoards = [];
  const view = $('view-report');
  view.replaceChildren();
  const many = reports.length > 1;
  const all = Report.overall(reports);
  const boards = [];

  const head = el('div', 'card report-head');
  head.append(el('h2', '', many ? T`Your ${reports.length} games` : T`Your game against ${reports[0].opp || T('your opponent')}`));
  const tiles = el('div', 'tiles');
  const tile = (value, label, cls) => { const d = el('div', `tile${cls ? ` ${cls}` : ''}`); d.append(el('b', '', String(value)), el('span', '', label)); tiles.append(d); };
  if (many) tile(`${all.tiles.wins}-${all.tiles.losses}-${all.tiles.draws}`, T('won, lost, drawn'));
  tile(all.tiles.blunders, T('blunders'), 'bad');
  tile(all.tiles.mistakes, T('mistakes'), 'warn');
  tile(`${all.tiles.best} / ${all.tiles.mine}`, T('first-choice moves'), 'good');
  if (all.tiles.accuracy != null) tile(`${all.tiles.accuracy}%`, T('accuracy, estimated'));
  head.append(tiles);
  const jump = (r) => {
    const b = el('button', 'chip ref', r.label);
    b.addEventListener('click', () => {
      const target = document.getElementById(`moment-${r.g}-${r.ply}`);
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('flash'); setTimeout(() => target.classList.remove('flash'), 1800);
    });
    return b;
  };
  const points = (title, items, cls, none) => {
    const box = el('div', `points ${cls}`);
    box.append(el('h3', '', title));
    if (!items.length) { box.append(el('p', 'tiny', none)); return box; }
    const ul = el('ul', 'report-list');
    for (const it of items) {
      const li = el('li'); li.append(el('span', '', it.text));
      if (it.rule) li.append(el('span', 'rule', it.rule));
      if (it.refs.length) { const row = el('div', 'row'); for (const r of it.refs.slice(0, 8)) row.append(jump(r)); li.append(row); }
      ul.append(li);
    }
    box.append(ul);
    return box;
  };
  head.append(points(T('What you do well'), all.good, 'good', T('Nothing stood out in so few moves.')), points(T('What costs you most'), all.bad, 'bad', T('No slip stood out. Keep checking every move before you let go of the piece.')));
  const fens = new Set(reports.flatMap((r) => r.moments.map((m) => m.fen)));
  const cards = app.data.deck.cards.filter((c) => fens.has(c.fen));
  if (cards.length) {
    const row = el('div', 'row');
    const b = el('button', 'accent', cards.length === 1 ? T('Try the key moment yourself') : T`Try the ${cards.length} key moments yourself`);
    b.addEventListener('click', () => { location.hash = 'play'; showView('board'); startReview(cards.slice(0, 12), 'postgame'); });
    row.append(b); head.append(row);
  }
  head.append(el('p', 'tiny', T('On the small boards, red is the move you played and green is the better move. Tap a board, or any move in a list, to see it on the big board.')));
  view.append(head);

  reports.forEach((r, g) => {
    const card = el('div', 'card report-game');
    const colour = r.human === 'w' ? T('White') : T('Black');
    const opp = r.bot ? `${r.opp || T('Bot')} (${r.bot})` : (r.opp || T('your opponent'));
    const res = r.result === 'win' ? T('won') : r.result === 'loss' ? T('lost') : r.result === 'draw' ? T('drawn') : T('result not given');
    card.append(el('h3', '', many ? T`Game ${g + 1}: ${colour} against ${opp}, ${res} in ${r.fullMoves} moves` : T`${colour} against ${opp}, ${res} in ${r.fullMoves} moves`));
    const sub = [r.t ? new Date(r.t).toLocaleDateString(LOCALE) : '', r.opening, r.how].filter(Boolean).join(' \u00b7 ');
    if (sub) card.append(el('p', 'tiny', sub));
    card.append(el('p', '', `${r.accuracy != null ? `${T`Accuracy about ${r.accuracy}%.`} ` : ''}${T`Blunders ${r.counts.blunders}, mistakes ${r.counts.mistakes}, inaccuracies ${r.counts.inaccuracies}, strong moves ${r.counts.strong}.`}`));
    if (r.curve) {
      // Winning chances through the game: above the middle line the learner is ahead. Dots are the moves that cost most.
      const W = 600; const H = 96; const X = (x) => (x / r.curve.plies) * W; const Y = (y) => H - (y / 100) * H;
      const line = r.curve.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');
      const dots = r.curve.points.filter((p) => p.cls).map((p) => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="4.5" class="${p.cls}"/>`).join('');
      const t = document.createElement('template');
      t.innerHTML = `<svg class="curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img"><path class="area" d="${line} L${W} ${H} L0 ${H} Z"/><path class="mid" d="M0 ${H / 2} L${W} ${H / 2}"/><path class="line" d="${line}"/>${dots}</svg>`;
      const svg = t.content.firstChild;
      svg.setAttribute('aria-label', T('Your winning chances through the game'));
      const fig = el('div', 'curve-box');
      fig.append(svg, el('p', 'tiny', T('Your winning chances through the game. Above the line you were ahead; the dots are the moves that cost you most.')));
      card.append(fig);
    }
    const list = el('div', 'report-moves');
    r.moves.forEach((m, i) => {
      if (m.white || i === 0) list.append(el('span', 'n', m.white ? `${m.n}.` : `${m.n}...`));
      const b = el('b', [m.mine ? 'mine' : '', m.cls].filter(Boolean).join(' '), m.san + m.glyph);
      b.addEventListener('click', () => openReplay(r.id, m.ply));
      list.append(b);
    });
    card.append(list);
    if (r.moments.length) {
      const box = el('div', 'moments');
      for (const m of r.moments) {
        const item = el('div', `moment ${m.kind}`); item.id = `moment-${g}-${m.ply}`;
        const mini = el('div', 'mini');
        const text = el('div', 'moment-text');
        text.append(el('h4', '', `${m.no} ${m.san}${m.glyph}`), el('p', 'kind', m.label));
        for (const l of m.lines) text.append(el('p', '', l));
        if (m.rule) text.append(el('p', 'rule', m.rule));
        const show = el('button', 'accent small', T('Show me'));
        const go = () => showFromReport(r.id, m.ply, m.kind);
        show.addEventListener('click', go); mini.addEventListener('click', go);
        const acts = el('div', 'row'); acts.append(show); text.append(acts);
        item.append(mini, text); box.append(item);
        const played = { orig: m.from, dest: m.to, brush: m.kind === 'strong' ? 'green' : m.kind === 'blunder' || m.kind === 'mistake' ? 'red' : 'yellow' };
        boards.push({ node: mini, fen: m.fen, orientation: side(r.human), shapes: [played, ...(m.best && m.kind !== 'strong' ? [{ orig: m.best.from, dest: m.best.to, brush: 'green' }] : [])] });
      }
      card.append(box);
    } else card.append(el('p', 'tiny', T('No move of yours in this game needed a closer look.')));
    const foot = el('div', 'row');
    const step = el('button', '', T('Step through this game on the board'));
    step.addEventListener('click', () => openReplay(r.id));
    foot.append(step); card.append(foot);
    view.append(card);
  });
  const back = el('div', 'row');
  const plan = el('button', '', T('Back to your games'));
  plan.addEventListener('click', () => { location.hash = 'games'; });
  back.append(plan); view.append(back);
  // The small boards are drawn once they are on the page, so they know their size.
  for (const x of boards) {
    reportBoards.push(Chessground(x.node, { fen: x.fen, orientation: x.orientation, viewOnly: true, coordinates: false, animation: { enabled: false }, highlight: { lastMove: false, check: false }, drawable: { enabled: false, visible: true, autoShapes: x.shapes } }));
  }
}

// One key moment of the report, played through on the big board.
export async function showFromReport(id, ply, kind) {
  const detail = await gameDoc(id).catch(() => null);
  if (!detail || !Array.isArray(detail.moves)) return;
  if (app.mode === 'review') exitReview(false);
  location.hash = 'play';
  showView('board');
  app.replay = null;
  mountReplay(detail, null);
  clearLog();
  const talk = talkNow();
  const rec = talk ? talk.recs.find((x) => x.ply === ply) : null;
  if (!rec) { showStep(ply); return; }
  seek(Math.max(0, ply - 1));
  const box = say({
    tone: kind === 'strong' ? 'good' : kind === 'mate' || kind === 'missed' ? 'hint' : 'bad', title: T('On the board'), lines: [],
    actions: [{ label: T('Back to the report'), primary: true, fn: () => openReport(app.reportIds || [id]) }, { label: T('Step through from here'), fn: () => showStep(ply) }],
  });
  box.classList.add('board-notes');
  present(talk, { recs: [rec] }, box, false);
}
