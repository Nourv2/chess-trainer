// The coach's plan: what comes next, and starting it.

import { BOTS } from '../../bots.js';
import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import * as Path from '../../lessons.js';
import * as Plan from '../../plan.js';
import * as Teach from '../../teach.js';
import { app } from '../core/state.js';
import { $ } from '../core/util.js';
import { newGame } from '../game/loop.js';
import { exitReplay } from '../game/replay.js';
import { runCheckup } from './checkup.js';
import { courseLabel, runCourse, runWarmup } from './course-run.js';
import { dailyStep } from './daily.js';
import { startLesson } from './lesson.js';
import { exitReview } from './review-answer.js';
import { startPuzzleSet, startReview } from './review.js';
import { runStage, stageTitle } from '../openings/page.js';
import { showView } from '../router.js';

export function nextStep() {
  const stage = Math.min(app.data.profile.stage, Plan.STAGES.length);
  const toBoard = () => { if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false); location.hash = 'play'; showView('board'); };
  if (app.pendingMoments.length) {
    const n = app.pendingMoments.length;
    return { label: T`replay ${n} key moment${n === 1 ? '' : 's'} from your last game`, run: () => { const c = app.pendingMoments; app.pendingMoments = []; startReview(c, 'postgame'); } };
  }
  if (app.game && !app.game.over && !app.game.drill && !app.game.mini && !app.game.free && app.game.chess.history().length) {
    return { label: T`finish your game against ${app.game.bot.name}`, run: toBoard };
  }
  const today = dailyStep(); // the ten minutes he has started go first
  if (today) return today;
  // Each day starts by bringing back what has already been passed, so that it stays.
  const warm = Course.warmupLeft(app.data.profile);
  if (warm) {
    const n = warm.themes.length;
    return {
      label: n ? T`a warm-up of ${n} position${n === 1 ? '' : 's'} from steps you have passed${warm.line ? T(', then one opening line') : ''}` : T('a warm-up: one opening line from memory'),
      run: () => runWarmup(warm),
    };
  }
  const mine = openingStep();
  if (mine) return mine;
  // With a level chosen, the coach goes by the path of that bracket, bent by his last check-up.
  if (app.data.profile.level) { const x = pathStep(); if (x) return x; }
  // The course comes before everything else: one step at a time, and no full games until it is done.
  const step = app.data.profile.level ? null : Course.current(app.data.profile);
  if (step) return { label: courseLabel(step), run: () => runCourse(step) };
  const due = Plan.dueCards(app.data.deck.cards);
  if (due.length) {
    const n = Math.min(due.length, 12);
    return { label: T`review ${n} of your own mistake${n === 1 ? '' : 's'}`, run: () => startReview(due.slice(0, 12), 'deck') };
  }
  const left = Plan.DAILY_PUZZLES - Plan.today(app.data.profile).puzzles;
  const set = left > 0 ? Teach.dailySet(app.data.profile, stage, left) : null;
  if (set && set.cards.length) return { label: set.label, run: () => startPuzzleSet(set) };
  const bot = BOTS[app.data.profile.bot];
  const color = app.data.profile.lastColor === 'w' ? 'b' : 'w';
  // Every second training game is against the same bot playing for cheap tricks; later stages add a clock.
  const played = app.data.games.list.filter((x) => x.kind === 'game').length;
  const style = played >= 2 && app.data.profile.lastStyle !== 'tricky' ? 'tricky' : 'steady';
  const minutes = app.data.profile.settings.clock === false ? 0 : Plan.CLOCK_BY_STAGE[stage - 1] || 0;
  return {
    label: T`a game against ${bot.name} (${bot.elo}) as ${color === 'w' ? T('White') : T('Black')}${style === 'tricky' ? T(', playing for tricks') : ''}${minutes ? T`, ${minutes} minutes each` : ''}`,
    run: () => { location.hash = 'play'; showView('board'); newGame({ botIndex: app.data.profile.bot, color, style, clock: minutes }); },
  };
}

// The next thing on the path: a check-up when ten lessons have gone by, mistakes that are due, a game after every
// fifth lesson so that what was learned gets used, otherwise the next lesson.
// With a way of learning chosen, one piece of opening work a day is part of the coach's order.
function openingStep() {
  const c = Course.state(app.data.profile);
  if (!Course.choice(app.data.profile).mode || c.openDay === Course.dayOf(Date.now())) return null;
  const n = Course.nextOpening(app.data.profile);
  return n ? { label: T`your opening, ${n.op.title}: ${stageTitle(n.op, n.stage)}`, run: () => runStage(n.op, n.stage) } : null;
}

function pathStep() {
  const p = Path.state(app.data.profile);
  if (Path.checkDue(app.data.profile)) return { label: T`your check-up: I go through your last ${Path.EVERY} lessons and your games`, run: runCheckup };
  const due = Plan.dueCards(app.data.deck.cards);
  if (due.length) {
    const n = Math.min(due.length, 12);
    return { label: T`review ${n} of your own mistake${n === 1 ? '' : 's'}`, run: () => startReview(due.slice(0, 12), 'deck') };
  }
  const back = Path.dueAgain(app.data.profile);
  if (back) return { label: T`a short look back at "${back.title}"`, run: () => startLesson(back.lesson, true) };
  const next = Path.upcoming(app.data.profile)[0];
  const lastGame = app.data.games.list.filter((g) => ['game', 'free', 'import'].includes(g.kind)).slice(-1)[0];
  const since = p.log.filter((x) => !lastGame || x.t > lastGame.t).length;
  if (since >= 5 || !next) return null; // a game, from the plan below
  return { label: T`the lesson "${next.title}"`, run: () => runEntry(next), entry: next };
}

export function runEntry(e) { if (e.step) runCourse(e.step); else startLesson(e.lesson); }

export function runNextStep() {
  $('modal').hidden = true;
  nextStep().run();
}
