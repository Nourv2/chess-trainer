// The daily session: about ten minutes, one button. Remember something, learn something, use something.
// What moves a rating most per hour is a lesson or a look at his own games, so that is the middle part.
// While it runs, "Next" everywhere leads to its next part (see next-step.js).

import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import * as Path from '../../lessons.js';
import * as Plan from '../../plan.js';
import * as Playout from '../../playout.js';
import * as Punish from '../../punish.js';
import { THEMES } from '../../puzzles.js';
import * as Teach from '../../teach.js';
import { app } from '../core/state.js';
import { el } from '../core/util.js';
import { anyCards } from './any.js';
import { startLesson } from './lesson.js';
import { startPlayout, startPunish } from './playout-run.js';
import { startPuzzles, startReview } from './review.js';
import { startDepth } from '../openings/depth-run.js';
import { refreshChrome } from '../router.js';

const PARTS = ['warm', 'weak', 'play'];
const EASY = ['mate1', 'free', 'save'];
const FOR_GAP = { give: 'save', take: 'free', threat: 'defend', mate: 'mate1', tactic: 'fork' };

// Today's session: { d: day, done: [parts], on: is it running }. A new day starts a new one.
function today() {
  const d = Course.dayOf(Date.now()); const was = app.data.profile.daily;
  if (!was || was.d !== d || !Array.isArray(was.done)) app.data.profile.daily = { d, done: [], on: false, days: (was && was.days) || 0 };
  return app.data.profile.daily;
}
const dailyLeft = () => PARTS.filter((p) => !today().done.includes(p));

// What each part is today. The weak spot comes from his check-up and his games; without either, from the plan.
function weakTheme() {
  const gap = Path.examine(app.data).weak.find((g) => FOR_GAP[g]);
  if (gap) return FOR_GAP[gap];
  const f = Plan.focus(app.data.games.list); const t = f && Teach.conceptOfTag(f.tag);
  return THEMES[t] ? t : 'fork';
}
// His own mistakes and a new lesson take turns when there is both.
function lessonToday() {
  const next = app.data.profile.level ? Path.upcoming(app.data.profile).find((e) => e.lesson) : null;
  return next ? next.lesson : null;
}
const own = () => Plan.dueCards(app.data.deck.cards).length >= 3 && (today().days % 2 === 0 || !lessonToday());
// An opening every other day; in between, a position of his own or a mistake to punish.
function openingToday() {
  if (today().days % 2) return null;
  const { picks } = Course.choice(app.data.profile);
  return picks.length ? picks[(today().days / 2) % picks.length] : null;
}
const WHAT = {
  warm: () => T('Remember: five positions, and some hold nothing'),
  weak: () => (own() ? T('Learn: mistakes from your own games') : lessonToday() ? T`Learn: ${lessonToday().title}` : T`Your weak spot: ${THEMES[weakTheme()].title.toLowerCase()}`),
  play: () => {
    const id = openingToday();
    if (id) return T`One run in your opening: ${Course.opening(id).title}`;
    return Playout.nextCard(app.data.deck.cards) ? T('Play on from one of your own mistakes') : T('Punish one beginner mistake');
  },
};
const RUN = {
  warm: () => {
    // What is due from the steps he has passed comes first; it then counts as the day's warm-up.
    const due = Course.warmupLeft(app.data.profile); const themes = due ? due.themes.slice(0, 3) : [];
    const ideas = themes.map((theme) => Plan.pickPuzzles(app.data.profile, { theme, n: 1 })[0]).filter(Boolean);
    const more = ideas.length < 3 ? Plan.pickPuzzles(app.data.profile, { themes: EASY, n: 3 - ideas.length, exclude: new Set(ideas.map((p) => p.id)) }) : [];
    startReview(anyCards([...ideas, ...more], 2), 'puzzles');
    if (ideas.length) app.review.warm = true;
  },
  weak: () => {
    // His own mistakes of today come first: nothing shows a weak spot better.
    if (own()) { startReview(Plan.dueCards(app.data.deck.cards).slice(0, 5), 'deck'); return; }
    if (lessonToday()) { startLesson(lessonToday()); return; }
    startPuzzles(Plan.pickPuzzles(app.data.profile, { theme: weakTheme(), n: 5 }), false);
  },
  play: () => {
    const id = openingToday(); if (id) { startDepth(id); return; }
    const c = Playout.nextCard(app.data.deck.cards);
    if (c) startPlayout(c); else startPunish(Punish.next(app.data.profile));
  },
};

export function startDaily() {
  const t = today();
  const part = dailyLeft()[0]; if (!part) { t.on = false; return; }
  RUN[part](); // leaving what was open before rests the session, so it is marked as running afterwards
  t.on = true; t.now = part; app.store.save('profile');
}
// The next part, in the form nextStep() gives; null when no session is running.
export function dailyStep() {
  const t = today(); const part = dailyLeft()[0];
  if (!t.on || !part) return null;
  return { label: T`${WHAT[part]()} (part ${PARTS.length - dailyLeft().length + 1} of ${PARTS.length} today)`, run: startDaily };
}
// Something was finished. kind: 'set' (positions), 'opening' or 'task'. true when that ended the session.
export function dailyDone(kind) {
  const t = today(); if (!t.on || !t.now) return false;
  if ((t.now === 'play') === (kind === 'set')) return false;
  t.done.push(t.now); t.now = null;
  const over = !dailyLeft().length;
  if (over) { t.on = false; t.days = (t.days || 0) + 1; }
  app.store.save('profile'); refreshChrome();
  return over;
}
// He stopped in the middle: the session rests until he takes it up again from the home page.
export function dailyRest() { const t = today(); if (t.on) { t.on = false; t.now = null; app.store.save('profile'); } }
export const dailyOver = () => T('That was today\'s session. See you tomorrow.');

export function dailyCard() {
  const left = dailyLeft(); const card = el('div', 'card daily'); card.id = 'daily-card';
  card.append(el('h2', '', T('Ten minutes today')));
  const list = el('ol', 'daily-parts');
  for (const p of PARTS) {
    const done = !left.includes(p); const li = el('li', done ? 'done' : p === left[0] ? 'now' : '');
    li.append(el('span', 'tick', done ? '\u2713' : String(PARTS.indexOf(p) + 1)), el('span', '', WHAT[p]()));
    if (done) li.setAttribute('aria-label', T`${WHAT[p]()}: done`);
    list.append(li);
  }
  card.append(list);
  if (!left.length) { card.append(el('p', 'tiny', T('Done for today. It starts again tomorrow.'))); return card; }
  const b = el('button', 'accent', left.length === PARTS.length ? T('Start the ten minutes') : T('Carry on')); b.id = 'daily-go';
  b.addEventListener('click', startDaily);
  const row = el('div', 'row'); row.append(b); card.append(row);
  return card;
}
