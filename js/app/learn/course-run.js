// The step-by-step course and the daily warm-up.

import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import * as Path from '../../lessons.js';
import * as Plan from '../../plan.js';
import { say, sayMsg } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, el, side } from '../core/util.js';
import { newGame } from '../game/loop.js';
import { exitReplay } from '../game/replay.js';
import { nextStep, runNextStep } from './next-step.js';
import { exitReview } from './review-answer.js';
import { puzzleCard, setMode, startReview, startTheme } from './review.js';
import { playLine, startOpening } from '../openings/learn.js';
import { startMini } from '../openings/mini.js';
import { renderPlan } from '../pages/plan.js';
import { refreshChrome, showView } from '../router.js';

export const courseLabel = (step) => T`${step.title} (step ${Course.numberOf(step)} of ${Course.STEPS.length})`;

export function runCourse(step) {
  app.data.profile.now = step.id; // the step he is working on, whatever its place in the course
  if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
  if (step.type === 'theme') { startTheme(step.ref, false); return; }
  if (step.type === 'opening') { startOpening(step.ref); return; }
  if (step.type === 'mini') { startMini(step.ref); return; }
  const d = Plan.DRILLS.find((x) => x.id === step.ref);
  location.hash = 'play'; showView('board');
  newGame({ drill: d });
}

// Called after anything that can finish a step, with the step he was on before: says so when it is passed.
// The steps that are behind him, so that one passed out of order is noticed too.
export function stepsPassed() { for (const s of Course.STEPS) Course.standing(s, app.data.profile); return new Set(Object.keys(Course.state(app.data.profile).passed)); }
export function coursePassed(before, lines = [], had = null) {
  const now = Course.current(app.data.profile);
  if (!before || (now && now.id === before.id)) {
    const after = had ? stepsPassed() : null;
    before = had ? Course.STEPS.find((s) => after.has(s.id) && !had.has(s.id)) : null;
    if (!before) return false;
  }
  Path.record(app.data.profile, Path.entry(`c:${before.id}`), 1, 1);
  app.store.save('profile');
  sound('right');
  if (app.review) app.review.passed = before.title; // said again when the set is over, where it cannot be missed
  say({
    tone: 'good', title: T`Step passed: ${before.title}`,
    lines: [...lines, app.data.profile.level ? T`Next: ${nextStep().label}.` : now ? T`Next: ${now.title}. ${now.goal}` : T('That was the last step of the course. From here you play full games, and every one of them is built on what you now do without thinking.')],
  });
  refreshChrome();
  return true;
}

export function courseCard() {
  const card = el('div', 'card');
  const now = Course.current(app.data.profile);
  card.append(el('h2', '', T('Your course: one thing at a time')));
  card.append(el('p', 'tiny', now
    ? T('Each step teaches one fundamental and has to be solid before the next one opens. What you have passed comes back in a short warm-up at the start of each day, so it stays. No full games until the fundamentals and your three openings are in place. Free play stays open whenever you want it.')
    : T('Course finished. The plan below takes over: full training games.')));
  // Only the part he is in stands open; the others show how much of them is passed and open with a tap.
  let part = ''; let box = null;
  for (const step of Course.STEPS) {
    if (step.part !== part) {
      part = step.part;
      const steps = Course.STEPS.filter((s) => s.part === part);
      const passed = steps.filter((s) => Course.standing(s, app.data.profile).done).length;
      box = el('details', 'course-box');
      box.open = Boolean(now && steps.some((s) => s.id === now.id));
      const head = el('summary', 'course-part');
      head.append(el('span', '', part), el('span', `st${passed === steps.length ? ' ok' : ''}`, T`${passed} of ${steps.length}`));
      box.append(head);
      card.append(box);
    }
    const st = Course.standing(step, app.data.profile);
    const isNow = now && now.id === step.id;
    const row = el('div', `course-row ${st.done ? 'done' : isNow ? 'now' : 'later'}`);
    row.append(el('span', 'tick', st.done ? '\u2713' : isNow ? '\u25B6' : '\u25CB'), el('span', 'name', `${Course.numberOf(step)}. ${step.title}`));
    row.append(el('span', 'st', st.text));
    if (isNow || st.done) {
      const go = el('button', isNow ? 'small primary' : 'small', isNow ? T('Start') : T('Again'));
      go.addEventListener('click', () => runCourse(step));
      row.append(go);
    }
    box.append(row);
    if (isNow) {
      const goal = el('p', 'tiny course-goal', T`To pass: ${step.goal} `);
      const skip = el('button', 'link', T('I already know this: skip it'));
      skip.addEventListener('click', () => { Course.state(app.data.profile).skip[step.id] = true; app.store.save('profile'); renderPlan(); refreshChrome(); });
      goal.append(skip);
      box.append(goal);
    }
  }
  return card;
}

// What has been passed comes back: a few positions with the idea's name hidden, then one opening line from memory.
export function runWarmup(warm) {
  if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
  if (!warm.themes.length) { startWarmLine(warm.line); return; }
  const cards = warm.themes.map((theme) => Plan.pickPuzzles(app.data.profile, { theme, n: 1 })[0]).filter(Boolean).map((p) => puzzleCard(p, true));
  if (!cards.length) { Course.state(app.data.profile).warm.puzzles = true; runNextStep(); return; }
  startReview(cards, 'puzzles');
  app.review.warm = true;
  const first = $('log').firstChild;
  const note = sayMsg({ title: T('Warm-up'), lines: [T`${cards.length} position${cards.length === 1 ? '' : 's'} from steps you have already passed. I am not saying which idea each one is: that is how it is in a game.`, T('What you solve first try waits longer before it comes back. What you miss comes back tomorrow.')] });
  $('log').insertBefore(note, first);
}

function startWarmLine(pick) {
  const op = Course.opening(pick.op);
  const line = op && op.lines.find((l) => l.id === pick.line);
  if (!line) { Course.state(app.data.profile).warm.line = true; runNextStep(); return; }
  location.hash = 'play'; showView('board');
  setMode('review'); // first: it banks a rush that is still running
  app.review = null; app.replay = null;
  app.opening = { op, queue: [line], k: 0, warm: true, line, sans: Course.lineMoves(line) };
  refreshChrome();
  $('verdict').replaceChildren();
  app.orientation = side(op.side);
  $('top-name').textContent = op.short;
  playLine();
}
