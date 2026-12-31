// The cards of the Games page.

import { BOTS } from '../../bots.js';
import { t as T } from '../../i18n.js';
import * as Plan from '../../plan.js';
import { app } from '../core/state.js';
import { LOCALE, el } from '../core/util.js';
import { openImport } from '../game/import.js';
import { openReplay } from '../game/replay.js';
import { openReport } from './report.js';

export function realGamesCard() {
  const yours = el('div', 'card');
  yours.append(el('h3', '', T('Your real games')), el('p', '', T('Played someone over the board or online? Paste the moves afterwards. I go through your moves, show you the turning point, and put your mistakes in your review pile.')));
  const bring = el('button', '', T('Review a game you played elsewhere'));
  bring.addEventListener('click', openImport);
  const bringRow = el('div', 'row'); bringRow.append(bring);
  const outside = app.data.games.list.filter((g) => g.kind === 'import' && g.id).slice(-6);
  if (outside.length) {
    const rep = el('button', 'accent', outside.length === 1 ? T('See the report on that game') : T`See the report on my last ${outside.length} games`);
    rep.addEventListener('click', () => openReport(outside.map((g) => g.id)));
    bringRow.append(rep);
  }
  yours.append(bringRow);
  return yours;
}

function gameRow(g) {
  const bot = BOTS.find((b) => b.elo === g.bot);
  const who = g.kind === 'import' || g.rival ? (g.opp || T('elsewhere')) : `${bot ? `${bot.name} (${bot.elo})` : String(g.bot)}${g.style === 'tricky' ? T(', tricks') : ''}`;
  const row = el('div', 'game-row');
  const text = el('div');
  text.append(el('strong', 'who', who), el('span', 'when', `${new Date(g.t).toLocaleDateString(LOCALE)} \u00b7 ${g.blunders === 1 ? T('1 blunder') : T`${g.blunders} blunders`}`));
  const cell = el('span', 'two');
  if (g.id) {
    const b = el('button', 'small', T('Replay')); b.addEventListener('click', () => openReplay(g.id));
    const rp = el('button', 'small', T('Report')); rp.addEventListener('click', () => openReport([g.id]));
    cell.append(b, rp);
  }
  row.append(el('span', `res ${g.result}`, g.result === 'win' ? T('W') : g.result === 'loss' ? T('L') : T('D')), text, cell);
  return row;
}

// His numbers over the last games, and the games themselves.
export function statsCard() {
  const m = Plan.metrics(app.data.games.list);
  const stats = el('div', 'card');
  const more = el('button', 'accent', T('See your progress')); more.id = 'to-progress'; more.addEventListener('click', () => { location.hash = 'progress'; });
  stats.append(el('h3', '', m.n ? T`Last ${m.n} game${m.n === 1 ? '' : 's'}` : T('Your numbers')));
  const grid = el('div', 'grid2');
  const stat = (v, label) => { const s = el('div', 'stat'); s.append(el('b', '', v), el('span', '', label)); grid.append(s); };
  if (m.n) stat(m.giveaways.toFixed(1), T('pieces given away per game'));
  if (m.freeOffered) stat(`${Math.round(m.freeRate * 100)}%`, T('free pieces taken'));
  if (m.n) stat(m.blunders.toFixed(1), T('blunders per game'));
  if (m.winningCount) stat(`${Math.round(m.conversion * 100)}%`, T('winning positions converted'));
  if (m.n) stat(m.hints.toFixed(1), T('moves with a hint per game'));
  stat(String(app.data.deck.cards.length), T('mistakes saved for review'));
  const moreRow = el('div', 'row'); moreRow.append(more);
  stats.append(grid, moreRow);
  if (!m.n) stats.append(el('p', 'tiny', T('More numbers appear here once you finish a game with the coach.')));
  const recent = app.data.games.list.filter((g) => g.kind === 'game' || g.kind === 'free' || g.kind === 'import').slice(-12).reverse();
  if (recent.length) {
    const wrap = el('div', 'game-rows');
    for (const g of recent) wrap.append(gameRow(g));
    stats.append(wrap);
    stats.append(el('p', 'tiny', T('Full move lists are kept for your last 40 games.')));
  }
  return stats;
}
