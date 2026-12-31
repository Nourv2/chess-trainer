// The home page: the next step, numbers, recent games.

import * as Arena from '../../arena.js';
import { BOTS } from '../../bots.js';
import { configured as cloudConfigured } from '../../cloud.js';
import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import * as Path from '../../lessons.js';
import * as Plan from '../../plan.js';
import { PUZZLES, THEMES } from '../../puzzles.js';
import * as Teach from '../../teach.js';
import { app } from '../core/state.js';
import { LOCALE, STANDALONE, el } from '../core/util.js';
import { reviewWaiting } from '../game/import.js';
import { resumeAction, whoLeft } from '../game/live.js';
import { openRival } from '../game/rival.js';
import { levelCard } from '../learn/checkup.js';
import { dailyCard } from '../learn/daily.js';
import { nextStep, runNextStep } from '../learn/next-step.js';
import { accountPanel } from './account.js';
import { icon } from './look.js';
import { openReport } from './report.js';
import { openPicker } from '../router.js';

// Days in a row with at least one game or exercise. A day not played yet does not break the run.
export function noteDay() {
  const d = Course.dayOf(Date.now()); const days = Array.isArray(app.data.profile.days) ? app.data.profile.days : [];
  if (days[days.length - 1] !== d) app.data.profile.days = [...days, d].slice(-400);
}
function streakDays(list) {
  const days = new Set([...list.map((g) => new Date(g.t).toDateString()), ...(Array.isArray(app.data.profile.days) ? app.data.profile.days : []).map((x) => new Date(`${x}T12:00:00`).toDateString())]);
  const d = new Date(); let n = 0;
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

export function pageHead(title, sub) {
  const head = el('div', 'page-head');
  head.append(el('h1', '', title), el('p', '', sub));
  return head;
}

// Home: what to do next, how it is going, and the ways in.
export function homeBlocks() {
  const out = [];
  const played = app.data.games.list.filter((g) => g.kind === 'game' || g.kind === 'free' || g.kind === 'import');
  const tally = app.data.profile.puzzles || {};
  const solved = PUZZLES.filter((p) => tally[p.id] && tally[p.id][1] > 0).length;
  const first = app.data.games.list.length === 0 && solved === 0 && !Arena.state(app.data.profile).n && !Path.state(app.data.profile).count;
  const visitor = document.documentElement.dataset.site === 'public' && first && !app.store.account;
  const due = Plan.dueCards(app.data.deck.cards).length;
  const s = Math.min(app.data.profile.stage, Plan.STAGES.length);

  const hero = el('div', 'hero');
  hero.append(el('p', 'eyebrow', visitor ? T('Free, and no account needed to start') : Path.band(app.data.profile.level) ? T`Your level: ${Path.band(app.data.profile.level).title}` : T`Stage ${s}: ${Plan.STAGES[s - 1].title}`));
  hero.append(el('h1', '', visitor ? T('Learn chess with a coach who shows you why') : first ? T('Welcome. Your first lesson is ready') : T('Welcome back')));
  hero.append(el('p', '', visitor ? T('Short lessons, puzzles and opponents at your level. When a move costs you, the coach shows what went wrong on the board, and your own mistakes come back as practice.') : T`Next on your plan: ${nextStep().label}.`));
  const row = el('div', 'row');
  const go = el('button', 'accent', first ? T('Start training') : T('Continue training'));
  go.id = 'home-go';
  go.addEventListener('click', runNextStep);
  const free = el('button', '', T('Play a game'));
  free.addEventListener('click', () => openPicker('free'));
  row.append(go, free);
  if (visitor && cloudConfigured()) { const sign = el('button', '', T('Sign in')); sign.addEventListener('click', () => accountPanel()); row.append(sign); }
  hero.append(row);
  out.push(hero);

  if (app.leftGame && !app.game) {
    const banner = el('div', 'banner'); const r = resumeAction();
    const b = el('button', 'accent', r.label); b.id = 'home-resume'; b.addEventListener('click', () => r.fn());
    banner.append(el('p', '', T`You left a game against ${whoLeft(app.leftGame)} unfinished.`), b);
    out.push(banner);
  }
  if (app.waitingNow.length) {
    const banner = el('div', 'banner');
    const b = el('button', 'accent', app.waitingNow.length === 1 ? T('Review my game') : T`Review my ${app.waitingNow.length} games`);
    b.addEventListener('click', () => reviewWaiting(app.waitingNow));
    banner.append(el('p', '', app.waitingNow.length === 1 ? T('One game you played elsewhere is waiting for the coach.') : T`${app.waitingNow.length} games you played elsewhere are waiting for the coach.`), b);
    out.push(banner);
  }

  if (!first || app.data.profile.level) out.push(dailyCard());

  const actions = el('div', 'actions');
  const action = (paths, title, note, fn) => {
    const b = el('button', 'action');
    const g = el('span', 'glyph'); g.append(icon(paths));
    b.append(g, el('b', '', title), el('span', 'note', note));
    b.addEventListener('click', fn);
    actions.append(b);
  };
  action('<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14.5 14.6A5 5 0 0 1 22 19"/>', T('Play a person'), STANDALONE ? T('On this device, or a friend by invite link') : T('Two players on this device'), openRival);
  action('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6M9 12h4"/>', T('Openings'), Course.choice(app.data.profile).picks.length ? Course.choice(app.data.profile).picks.map((x) => Course.opening(x).title).join(', ') : T`${Course.LIBRARY.length} to choose from`, () => { location.hash = 'openings'; });
  action('<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>', T('Puzzles'), Arena.state(app.data.profile).n ? T`Your rating: ${Arena.state(app.data.profile).r}` : T('5,000 positions, rated, and a rush'), () => { location.hash = 'puzzles'; });
  action('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8"/>', T('Famous games'), T('Find the moves the masters found'), () => { location.hash = 'famous'; });
  action('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>', T('Your mistakes'), due ? (due === 1 ? T('One position is due today') : T`${due} positions are due today`) : app.data.deck.cards.length ? T`${app.data.deck.cards.length} saved, none due today` : T('Nothing saved yet'), () => { location.hash = 'review'; });
  action('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', T('Game reports'), T('Every move marked, for games played here or elsewhere'), () => { location.hash = 'games'; });
  out.push(actions);

  if (first && !app.data.profile.level) out.push(levelCard()); // asked once, before the first lesson
  if (first) {
    // Nothing played yet: how a session goes, in place of numbers that would all be zero.
    const steps = el('div', 'steps');
    for (const [n, title, text] of [['1', T('Learn one idea'), T('A short lesson with a worked example on the board.')], ['2', T('Practise it'), T('Positions on that idea until you get them right first try.')], ['3', T('Play and review'), T('An opponent at your level, then the coach goes through your game.')]]) {
      const d = el('div', 'step'); d.append(el('span', 'num', n), el('b', '', title), el('span', 'note', text)); steps.append(d);
    }
    out.push(steps);
    return out;
  }
  const tiles = el('div', 'tiles');
  const tile = (value, label) => { const d = el('div', 'tile'); d.append(el('b', '', String(value)), el('span', '', label)); tiles.append(d); };
  const streak = streakDays(app.data.games.list);
  tile(streak, streak === 1 ? T('day in a row') : T('days in a row'));
  const all = Math.max(played.length, Number(app.data.profile.played) || 0); // the list itself keeps the last 80
  tile(all, all === 1 ? T('game played') : T('games played'));
  tile(solved, T('puzzles solved first try'));
  tile(BOTS[Math.min(app.data.profile.bot || 0, BOTS.length - 1)].elo, T('your training opponent'));
  out.push(tiles);
  return out;
}

// The last few games, each with its result and the way to its report.
export function recentGames(limit) {
  const card = el('div', 'card');
  card.append(el('h2', '', T('Recent games')));
  const recent = app.data.games.list.filter((g) => (g.kind === 'game' || g.kind === 'free' || g.kind === 'import') && g.id).slice(-limit).reverse();
  if (!recent.length) { card.append(el('p', '', T('No games yet. Play one and it appears here with its report.'))); return card; }
  const rows = el('div', 'game-rows');
  for (const g of recent) {
    const bot = BOTS.find((b) => b.elo === g.bot);
    const who = g.kind === 'import' || g.rival ? (g.opp || T('A game played elsewhere')) : bot ? `${bot.name} (${bot.elo})` : String(g.bot);
    const row = el('div', 'game-row');
    const text = el('div');
    text.append(el('strong', 'who', who), el('span', 'when', `${new Date(g.t).toLocaleDateString(LOCALE)} \u00b7 ${g.blunders === 1 ? T('1 blunder') : T`${g.blunders} blunders`}`));
    const b = el('button', 'small', T('Report'));
    b.addEventListener('click', () => openReport([g.id]));
    row.append(el('span', `res ${g.result}`, g.result === 'win' ? T('W') : g.result === 'loss' ? T('L') : T('D')), text, b);
    rows.append(row);
  }
  card.append(rows);
  const all = el('button', 'link', T('All games'));
  all.addEventListener('click', () => { location.hash = 'games'; });
  card.append(all);
  return card;
}

// What the coach has noticed about this learner, and what he is doing about it.
export function noticedCard() {
  const f = Plan.focus(app.data.games.list);
  const seen = el('div', 'card');
  seen.append(el('h2', '', T('What your coach has noticed')));
  const brief = Teach.briefing(app.data);
  for (const line of brief) seen.append(el('p', '', line));
  if (!brief.length) seen.append(el('p', '', T('Nothing yet. After two games I will know where your pieces go missing.')));
  const skills = el('ul', 'gates');
  const skillRow = (key, label) => {
    const k = (app.data.profile.skills || {})[key];
    const rate = Teach.skillRate(app.data.profile, key, 3);
    const li = el('li');
    li.append(el('span', `tick${rate !== null && rate >= 0.8 ? ' ok' : ''}`, rate !== null && rate >= 0.8 ? '\u2713' : '\u25CB'), el('span', '', label), el('span', 'now', rate === null ? T('not asked enough yet') : T`${Math.round(rate * 100)}% first time, last ${k.recent.length}`));
    skills.append(li);
  };
  skillRow('threat', T('Spotting what their move changed'));
  skillRow('guard', T('Seeing what is wrong with a risky move'));
  skillRow('why', T('Naming why a puzzle answer works'));
  seen.append(skills);
  const hw = app.data.profile.focusTheme && THEMES[app.data.profile.focusTheme.theme];
  if (hw && f) seen.append(el('p', 'tiny', T`Homework from your last game: puzzles on "${hw.title.toLowerCase()}", because of "${f.label.toLowerCase()}".`));
  return seen;
}
