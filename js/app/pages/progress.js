// The progress page: is he getting better, and what still costs him games.

import * as Coach from '../../coach.js';
import { L as W, t as T } from '../../i18n.js';
import * as Keep from '../../keep.js';
import * as Playout from '../../playout.js';
import * as Progress from '../../progress.js';
import { THEMES } from '../../puzzles.js';
import * as Teach from '../../teach.js';
import * as Timing from '../../timing.js';
import { app } from '../core/state.js';
import { LOCALE, el } from '../core/util.js';
import { startPlayout } from '../learn/playout-run.js';
import { startTheme } from '../learn/review.js';
import { lineChart } from './chart.js';
import { pageHead } from './home.js';

const dayText = (t) => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
const noon = (week) => new Date(`${week}T12:00:00`).getTime();
const oneIn = (x) => (Math.round(x * 10) / 10).toLocaleString('en', { maximumFractionDigits: 1 });

// The way from a kind of mistake to work on it: the puzzles on that idea, or his own positions of that kind.
function practise(tag) {
  const own = app.data.deck.cards.filter((c) => c.tag === tag && !(c.out && c.out.won));
  const theme = Teach.conceptOfTag(tag);
  if (THEMES[theme]) return () => startTheme(theme, false);
  return own.length ? () => startPlayout(Playout.nextCard(own)) : null;
}

function slipsCard(weeks) {
  const card = el('div', 'card');
  const rows = weeks.filter((w) => w.slips !== null);
  card.append(el('h2', '', T('Mistakes in your games')));
  if (rows.length < 2) {
    card.append(el('p', '', rows.length ? T`This week: ${oneIn(rows[0].slips)} blunders and mistakes in 40 moves. The line starts next week, when there is something to compare with.` : T('Play a few games, here or elsewhere, and the line starts.')));
    return card;
  }
  const first = rows[0].slips; const last = rows[rows.length - 1].slips; const by = Math.abs(last - first);
  const thin = Math.min(rows[0].games, rows[rows.length - 1].games) < 3; // one or two games say little about a week
  card.append(el('p', '', thin ? T('Lower is better. A week with one or two games says little, so give it a few more.') : by < 0.5 ? T('About the same as when you started.') : last < first ? T`Down from ${oneIn(first)} to ${oneIn(last)} since ${dayText(noon(rows[0].week))}. Lower is better.` : T`Up from ${oneIn(first)} to ${oneIn(last)} since ${dayText(noon(rows[0].week))}. That also happens when your opponents get stronger.`));
  card.append(lineChart({ title: T('Blunders and mistakes in 40 moves, week by week'), floor: 0, digits: 1,
    points: rows.map((w) => ({ label: dayText(noon(w.week)), value: w.slips, note: T`${w.games} game${w.games === 1 ? '' : 's'}, ${w.won} won` })) }));
  return card;
}

function ratingCards(weeks) {
  const out = [];
  const add = (title, points) => { if (points.length < 2) return; const c = el('div', 'card'); c.append(el('h2', '', title), lineChart({ title: T('Higher is better'), points })); out.push(c); };
  add(T('Your rating in the games you bring in'), (app.data.profile.ratings || []).slice(-60).map(([t, r]) => ({ label: dayText(t), value: r })));
  add(T('Your puzzle rating'), weeks.filter((w) => w.puzzle !== null).map((w) => ({ label: dayText(noon(w.week)), value: w.puzzle })));
  return out;
}

// Right again after days: the one number that says whether something was learned or only done.
function keptCard() {
  const k = Keep.lately(app.data.profile);
  const card = el('div', 'card'); card.append(el('h2', '', T('What has stuck')));
  if (k.share === null) { card.append(el('p', '', T('When something you got right comes back days later, I count whether you still know it. That is what learning is. A few more and the number appears here.'))); return card; }
  const tiles = el('div', 'tiles'); const d = el('div', 'tile'); d.append(el('b', '', `${Math.round(k.share * 100)}%`), el('span', '', T('still right, days later'))); tiles.append(d);
  card.append(tiles, el('p', '', k.share >= 0.8 ? T('That is solid. New lessons can come.') : k.share >= 0.6 ? T('Normal. What you missed comes back sooner.') : T('A lot is slipping away again. Do the look backs before new lessons for a while.')), el('p', 'tiny', T`${k.right} of ${k.asked} in the last weeks.`));
  return card;
}

const WAY = { better: ['\u2193', () => T('going down')], worse: ['\u2191', () => T('going up')], same: ['=', () => T('no change')] };
function trendCard() {
  const { games, before, rows } = Progress.trends(app.data.games.list);
  const card = el('div', 'card'); card.append(el('h2', '', T('Which mistakes, and are they going away?')));
  if (!games) { card.append(el('p', '', T('This fills in after your first games.'))); return card; }
  if (!rows.length) { card.append(el('p', '', T`No typical mistake in your last ${games} games.`)); return card; }
  card.append(el('p', 'tiny', before ? T`Per game: your last ${games} games against the ${before} before them.` : T`Per game, in your last ${games}. With three more games I can compare.`));
  const top = Math.max(...rows.flatMap((r) => [r.now, r.then || 0]));
  const list = el('ul', 'trend');
  for (const r of rows.slice(0, 5)) {
    const li = el('li'); const head = el('div', 'trend-head'); head.append(el('strong', '', Coach.TAG_LABEL[r.tag] || r.tag));
    if (WAY[r.way]) { const [sign, word] = WAY[r.way]; const way = el('span', `way ${r.way}`); way.append(el('i', '', sign), ` ${word()}`); head.append(way); }
    li.append(head);
    const bar = (name, v, cls) => { const row = el('div', 'trend-bar'); const track = el('span', 't'); const fill = el('i', cls); fill.style.width = `${top ? (v / top) * 100 : 0}%`; track.append(fill); row.append(el('span', 'n', name), track, el('b', '', oneIn(v))); return row; };
    if (r.then !== null) li.append(bar(T('Before'), r.then, 'then'));
    li.append(bar(T('Now'), r.now, 'now'));
    const go = r.now > 0 && r.way !== 'better' && practise(r.tag);
    if (go) { const b = el('button', 'small', T('Practise this')); b.setAttribute('aria-label', `${T('Practise this')}: ${Coach.TAG_LABEL[r.tag] || r.tag}`); b.addEventListener('click', go); li.append(b); }
    list.append(li);
  }
  card.append(list);
  return card;
}

function lossesCard() {
  const x = Progress.losses(app.data.games.list); if (!x.games) return null;
  const card = el('div', 'card'); card.append(el('h2', '', T('What still loses you games')));
  if (x.rows.length) {
    card.append(el('p', '', T`In your last ${x.games} lost game${x.games === 1 ? '' : 's'}:`));
    const ul = el('ul', 'report-list');
    for (const r of x.rows) { const li = el('li'); li.append(el('span', '', T`${Coach.TAG_LABEL[r.tag] || r.tag}: in ${r.games} of them, ${W.times(r.times)} in all.`)); if (Coach.RULES[r.tag]) li.append(el('span', 'rule', Coach.RULES[r.tag])); ul.append(li); }
    card.append(ul);
  }
  if (x.thrown) card.append(el('p', '', x.thrown === 1 ? T('One of them you were winning by a lot. Trade pieces when you are ahead and the win gets easier.') : T`${x.thrown} of them you were winning by a lot. Trade pieces when you are ahead and the win gets easier.`));
  if (!x.rows.length && !x.thrown) card.append(el('p', '', T('No single kind of mistake stands out in the games you lost.')));
  return card;
}

function timeText(h) {
  if (h.kind === 'hurry') return T`${h.hurried} of your ${h.slips} mistakes were played in under ${Timing.HURRY / 1000} seconds. Before every move: their checks, their captures, their threats.`;
  if (h.kind === 'idle') return T('You think long over moves where it makes little difference. When nothing is attacked and nothing can be taken, choose a sound move within ten seconds and keep the time for later.');
  return T('You use your time well: neither rushed mistakes nor long thinks over nothing stand out.');
}
function timeCard() {
  const h = Timing.habit(app.data.games.list.slice(-20));
  const card = el('div', 'card'); card.append(el('h2', '', T('Your time')));
  if (!h) { card.append(el('p', '', T('After two games played here I can tell you where you rush and where you think too long.'))); return card; }
  const tiles = el('div', 'tiles');
  const tile = (v, label) => { const d = el('div', 'tile'); d.append(el('b', '', v), el('span', '', label)); tiles.append(d); };
  tile(String(h.pace), T('seconds a move')); tile(`${h.hurried} / ${h.slips}`, T('mistakes played in a hurry')); tile(String(h.idle), T('long thinks over nothing'));
  card.append(tiles, el('p', '', timeText(h)));
  return card;
}

export function progressBlocks() {
  Progress.remember(app.data.profile, app.data.games.list);
  const weeks = Progress.weekly(app.data.profile);
  const back = el('button', 'link back-link', T('Back to your games')); back.addEventListener('click', () => { location.hash = 'games'; });
  return [back, pageHead(T('Your progress'), T('Whether you are getting better, and what still costs you games.')), slipsCard(weeks), keptCard(), trendCard(), lossesCard(), timeCard(), ...ratingCards(weeks)].filter(Boolean);
}
