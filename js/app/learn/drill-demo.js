// Endgame drills: the demonstration, the end of a drill, and their list.

import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Plan from '../../plan.js';
import * as Show from '../../show.js';
import { fenAfter, legalLine, tell } from '../board/demo.js';
import { say } from '../coach/log.js';
import { app } from '../core/state.js';
import { el } from '../core/util.js';
import { newGame } from '../game/loop.js';
import { coursePassed, stepsPassed } from './course-run.js';
import { endTask } from './playout-run.js';
import { refreshChrome, showView } from '../router.js';

// The mate played out on the board from the drill's starting position, both sides' best moves, so the method is seen before it is tried.
export async function watchDrill(g) {
  if (!g || g !== app.game || !g.drill || g.chess.history().length) return;
  const start = g.chess.fen();
  let line = g.drill.demo ? legalLine(start, g.drill.demo.split(' ')) : [];
  let fen = fenAfter(start, line);
  for (let k = 0; !g.drill.demo && k < 6 && line.length < 44 && !new Chess(fen).isGameOver(); k++) {
    let top = null;
    try { top = (await app.engine.search(fen, { movetime: 700 })).lines[0]; } catch { top = null; }
    if (g !== app.game || g.chess.history().length) return;
    const add = top ? legalLine(fen, top.pv) : [];
    if (!add.length) break;
    line = [...line, ...add];
    fen = fenAfter(start, line);
  }
  if (!line.length || app.mode !== 'game') return;
  const frames = Show.lineFrames(start, line, g.human, {});
  // A method that was written down is told in its own words, one sentence for each of his moves.
  let k = 0;
  if (g.drill.steps) for (const f of frames) if (f.move && f.move.mine && k < g.drill.steps.length) { f.text = g.drill.steps[k]; k += 1; }
  frames.push({ fen: start, last: null, tone: 'info', text: T('Back to the start. Now you: same idea, your own moves.'), shapes: [] });
  tell(frames, { title: T('How it is done'), you: g.human });
}

export function endDrill(g, result, how) {
  if (g.drill.group === 'task') { endTask(g, result, how); return; }
  const used = g.chess.history().filter((_, i) => i % 2 === 0).length;
  const won = result === 'win' && used <= g.drill.limit;
  const passed = won && !g.counters.takebacks;
  if (won && !passed) {
    say({ tone: 'hint', title: g.drill.group === 'convert' ? T`Won in ${used} moves, with take-backs` : T`Mate in ${used}, with take-backs`, lines: [T('That is how to practise it. It counts as passed when you do it once without taking a move back.')], actions: [{ label: T('Again, no take-backs'), primary: true, fn: () => newGame({ drill: g.drill }) }] });
    return;
  }
  if (passed) {
    const stepBefore = Course.current(app.data.profile); const had = stepsPassed();
    app.data.profile.drills[g.drill.id] = (app.data.profile.drills[g.drill.id] || 0) + 1;
    coursePassed(stepBefore, [], had);
    const advanced = Plan.maybeAdvance(app.data);
    app.store.save('profile');
    refreshChrome();
    say({ tone: 'good', title: g.drill.group === 'convert' ? T`Won in ${used} moves. Drill passed.` : T`Mate in ${used}. Drill passed.`, lines: [advanced ? T`Stage passed. You are now on stage ${advanced}.` : T`Passed ${app.data.profile.drills[g.drill.id]} time${app.data.profile.drills[g.drill.id] === 1 ? '' : 's'}.`], actions: [{ label: T('Again'), fn: () => newGame({ drill: g.drill }) }] });
  } else {
    say({ tone: 'bad', title: T('Not this time'), lines: [how, g.drill.tip], actions: [{ label: T('Try again'), primary: true, fn: () => newGame({ drill: g.drill }) }] });
  }
}

export function drillList() {
  const box = el('div', 'drills');
  for (const group of Plan.DRILL_GROUPS) {
    box.append(el('p', 'drill-group', group.title), el('p', 'tiny', group.note));
    for (const d of Plan.DRILLS.filter((x) => x.group === group.id)) {
      const row = el('div', 'row');
      const b = el('button', 'small', d.title);
      b.addEventListener('click', () => { location.hash = 'play'; showView('board'); newGame({ drill: d }); });
      const n = app.data.profile.drills[d.id] || 0;
      row.append(b, el('span', 'tiny', n ? T`Passed ${n} time${n === 1 ? '' : 's'}.` : T('not passed yet')));
      box.append(row);
    }
  }
  return box;
}
