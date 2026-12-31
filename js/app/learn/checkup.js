// The level, the check-up after every ten lessons, and the cards that show them.

import * as Course from '../../course.js';
import { L as W, lang, t as T } from '../../i18n.js';
import * as Path from '../../lessons.js';
import { app } from '../core/state.js';
import { LOCALE, el } from '../core/util.js';
import { runEntry, runNextStep } from './next-step.js';
import { renderPlan } from '../pages/plan.js';
import { refreshChrome, route } from '../router.js';

const gapList = (keys) => W.list(keys.map((g) => Path.GAPS[g].label.toLowerCase()));

export function runCheckup() {
  const c = Path.checkup(app.data);
  // What is weak also decides the puzzles of the day.
  const theme = { give: 'save', take: 'free', threat: 'defend', mate: 'mate1', tactic: 'fork' }[c.weak[0]];
  if (theme) app.data.profile.focusTheme = { theme, t: Date.now() };
  app.store.save('profile');
  location.hash = 'learn';
  route();
  const box = document.getElementById('checkup');
  if (box) box.scrollIntoView({ block: 'start' });
}

export function checkupCard() {
  const p = Path.state(app.data.profile);
  const c = p.checks[p.checks.length - 1]; const now = c && (c.lang || 'en') !== lang ? Path.examine(app.data) : null;
  const card = el('div', 'card checkup'); card.id = 'checkup';
  const left = Path.EVERY - Path.sinceCheck(app.data.profile);
  card.append(el('h2', '', T('Your check-up')));
  const dots = el('div', 'ten'); dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', T`${Math.min(Path.EVERY, Path.EVERY - left)} of ${Path.EVERY} lessons done`);
  for (let i = 0; i < Path.EVERY; i++) dots.append(el('i', i < Path.EVERY - left ? 'on' : ''));
  card.append(dots, el('p', 'tiny', left > 0 ? T`${left} more lesson${left === 1 ? '' : 's'}, then I go through your lessons and your games again and adjust the plan.` : T('Ten lessons done. Time to look at everything again.')));
  if (left <= 0) { const b = el('button', 'accent', T('Do the check-up')); b.addEventListener('click', runCheckup); const r = el('div', 'row'); r.append(b); card.append(r); }
  if (!c) { card.append(el('p', '', T('Nothing measured yet. Play a game or bring one in, and do a few lessons: then I can say where your points go.'))); return card; }
  card.append(el('p', 'tiny', c.games ? T`Last one: ${new Date(c.t).toLocaleDateString(LOCALE)}, from your last ${c.games} games and your exercises.` : T`Last one: ${new Date(c.t).toLocaleDateString(LOCALE)}, from your exercises. Games would make it sharper.`));
  const part = (title, keys, cls, none) => {
    const d = el('div', `points ${cls}`); d.append(el('h3', '', title));
    if (!keys.length) { d.append(el('p', 'tiny', none)); return d; }
    const ul = el('ul', 'report-list');
    for (const g of keys) {
      const li = el('li'); const trend = c.better.includes(g) ? T('better than last time') : c.worse.includes(g) ? T('worse than last time') : '';
      li.append(el('b', '', Path.GAPS[g].label), ...(trend ? [el('span', 'tiny', ` (${trend})`)] : []), el('span', 'rule', ((now && (now.facts[g] || [])) || c.facts[g] || []).join(' ')));
      if (cls === 'bad') li.append(el('span', '', Path.GAPS[g].habit));
      ul.append(li);
    }
    d.append(ul); return d;
  };
  card.append(part(T('What holds you back'), c.weak, 'bad', T('Nothing stands out. Keep going along the path.')), part(T('What is solid'), c.strong, 'good', T('Nothing is solid yet. That is normal at the start.')));
  const next = Path.upcoming(app.data.profile).slice(0, 3);
  if (next.length) {
    const d = el('div', 'points'); d.append(el('h3', '', T('So this is what I changed')));
    d.append(el('p', '', c.weak.length ? T`Lessons on ${gapList(c.weak)} move to the front${c.strong.length ? T`, and those on ${gapList(c.strong)} can wait` : ''}.` : T('The lessons stay in their normal order.')));
    d.append(el('p', '', T`Next: ${W.list(next.map((e) => e.title))}.`));
    card.append(d);
  }
  return card;
}

export function pickLevel(id) {
  app.data.profile.level = id;
  app.data.profile.bot = { b0: 1, b1: 2, b2: 4, b3: 6, b4: 8 }[id] ?? app.data.profile.bot; // an opponent of about that strength
  // With games already on file the coach starts from what he can see, not from zero.
  const p = Path.state(app.data.profile);
  if (!p.checks.length && Path.examine(app.data).games >= 2) Path.checkup(app.data);
  app.store.save('profile');
  renderPlan(); refreshChrome();
}

export function levelCard() {
  const card = el('div', 'card');
  const b = Path.band(app.data.profile.level);
  card.append(el('h2', '', b ? T('Your level') : T('What is your rating?')));
  card.append(el('p', '', b ? T('Pick another one whenever your rating has moved.') : T('Your Chess.com rapid rating is a good guide. Not sure? Take the lower one. I then teach what is missing at that level to reach the next.')));
  const row = el('div', 'levels');
  for (const x of Path.BANDS) {
    const bt = el('button', '', x.title); bt.setAttribute('aria-pressed', String(Boolean(b && b.id === x.id)));
    bt.addEventListener('click', () => pickLevel(x.id));
    row.append(bt);
  }
  card.append(row);
  return card;
}

export function nextCardOf(step) {
  const card = el('div', 'card next-up');
  card.append(el('p', 'eyebrow', T('Next')), el('h2', '', W.cap(step.label)));
  const go = el('button', 'accent', T('Start')); go.id = 'learn-go'; go.addEventListener('click', runNextStep);
  const row = el('div', 'row'); row.append(go); card.append(row);
  return card;
}

// A part of a page that opens with a tap.
export function fold(title, ...inside) {
  const d = el('details', 'course-box'); const h = el('summary', 'course-part'); h.append(el('span', '', title));
  d.append(h, ...inside); return d;
}

export function bandCard() {
  const b = Path.band(app.data.profile.level);
  const card = el('div', 'card');
  card.append(el('h2', '', T`From ${b.title.toLowerCase()} to the next level`));
  const ul = el('ul', 'report-list'); for (const t of b.lacks) ul.append(el('li', '', t));
  card.append(fold(T('What is usually missing at this level'), el('p', '', b.why), ul));
  const all = b.path.map(Path.entry); const n = all.filter((e) => Path.isDone(e, app.data.profile)).length;
  const meter = el('div', 'meter wide'); const fill = el('i'); fill.style.width = `${(n / all.length) * 100}%`; meter.append(fill);
  card.append(el('h3', '', T`Your path: ${n} of ${all.length} lessons`), meter);
  const next = Path.upcoming(app.data.profile);
  const keys = new Set(b.path); const extra = next.filter((e) => !keys.has(e.key));
  const check = Path.state(app.data.profile).checks.slice(-1)[0];
  const order = n === all.length ? all : [...next, ...all.filter((e) => Path.isDone(e, app.data.profile))];
  let shown = 0; const rest = fold(T`All ${order.length} lessons`);
  for (const e of order) {
    const done = Path.isDone(e, app.data.profile); const now = e === next[0] && !done;
    const row = el('div', `course-row ${done ? 'done' : now ? 'now' : ''}`);
    const name = el('span', 'name', e.title); name.append(el('span', 'gap', Path.GAPS[e.gap].label));
    if (check && !done && check.weak.includes(e.gap)) name.append(el('span', 'gap for-you', extra.includes(e) ? T('added for you') : T('your weak point')));
    row.append(el('span', 'tick', done ? '\u2713' : now ? '\u25B6' : '\u25CB'), name);
    const d = Path.state(app.data.profile).done[e.key];
    row.append(el('span', 'st', e.step ? (done ? '' : Course.standing(e.step, app.data.profile).text) : d ? T`${Math.round(d.best * 100)}% first try` : ''));
    const go = el('button', now ? 'small primary' : 'small', done ? T('Again') : T('Start'));
    go.addEventListener('click', () => runEntry(e)); row.append(go);
    (shown < 5 ? card : rest).append(row); shown += 1;
  }
  if (rest.children.length > 1) card.append(rest);
  card.append(el('p', 'tiny', b.ready));
  if (n === all.length) {
    const up = Path.BANDS[Path.BANDS.indexOf(b) + 1];
    if (up) { const bt = el('button', 'accent', T`Move up: ${up.title}`); bt.addEventListener('click', () => pickLevel(up.id)); card.append(bt); }
  }
  return card;
}
