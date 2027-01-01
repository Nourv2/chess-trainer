// The puzzles page.

import { t as T } from '../../i18n.js';
import * as Plan from '../../plan.js';
import * as Playout from '../../playout.js';
import { PUZZLES, THEMES } from '../../puzzles.js';
import * as Teach from '../../teach.js';
import { app } from '../core/state.js';
import { $, el } from '../core/util.js';
import { startAny } from '../learn/any.js';
import { arenaCards } from '../learn/arena-run.js';
import { punishCard, startPlayout } from '../learn/playout-run.js';
import { startPuzzles, startTheme } from '../learn/review.js';
import { pageHead } from './home.js';

export function renderPuzzles() {
  const view = $('view-puzzles');
  view.replaceChildren();
  const tally = app.data.profile.puzzles || {};
  const solved = PUZZLES.filter((p) => tally[p.id] && tally[p.id][1] > 0).length;
  const head = el('div', 'card');
  head.append(el('h2', '', T('One idea at a time')), el('p', 'tiny', T`${solved} of ${PUZZLES.length} solved first try`));
  head.append(el('p', '', T('Each idea starts with a short lesson and a worked example. Then you practise it on its own, and once it is reliable it comes back mixed in with the others, without its name.')));
  const row = el('div', 'row');
  const mixed = el('button', '', T('Mixed set of 10'));
  mixed.addEventListener('click', () => startPuzzles(Plan.pickPuzzles(app.data.profile, { n: 10 }), true));
  row.append(mixed, el('span', 'tiny', T('Themes hidden, like a real game.')));
  head.append(row);
  view.append(pageHead(T('Puzzles'), T('Solve at your level, race the clock, or work on one idea.')), ...arenaCards());
  const dueNow = Plan.dueCards(app.data.deck.cards).length;
  if (app.data.deck.cards.length) {
    const own = el('div', 'card');
    own.append(el('h3', '', T('Your mistakes')), el('p', '', dueNow ? (dueNow === 1 ? T('One position from your own games is due today.') : T`${dueNow} positions from your own games are due today.`) : T`${app.data.deck.cards.length} positions from your own games are saved. None is due today.`));
    const ownRow = el('div', 'row');
    const ownGo = el('button', '', dueNow ? T('Practise them') : T('Practise them anyway'));
    ownGo.addEventListener('click', () => { location.hash = 'review'; });
    const back = Playout.standing(app.data.deck.cards); const card = Playout.nextCard(app.data.deck.cards);
    const play = el('button', 'accent', T('Win one back')); play.id = 'playout-go'; play.addEventListener('click', () => startPlayout(card));
    ownRow.append(ownGo); if (card) ownRow.append(play);
    own.append(ownRow, el('p', 'tiny', `${T('Win one back: play on from a position you got wrong, against a bot, until you win it.')} ${T`${back.won} of ${back.all} won back.`}`));
    view.append(own);
  }
  const fam = el('div', 'card'); const famGo = el('button', '', T('Open')); famGo.addEventListener('click', () => { location.hash = 'famous'; });
  const famRow = el('div', 'row'); famRow.append(famGo);
  fam.append(el('h3', '', T('Famous games')), el('p', '', T('Find the moves the masters found')), famRow);
  const any = el('div', 'card'); any.id = 'any-card';
  const anyGo = el('button', 'accent', T('Start')); anyGo.id = 'any-go'; anyGo.addEventListener('click', startAny);
  const anyRow = el('div', 'row'); anyRow.append(anyGo);
  any.append(el('h2', '', T('Is there something here?')), el('p', '', T('Eight positions. Some hold something to win, others only look like it. You decide first, as in a real game.')), anyRow);
  view.append(any, punishCard(), fam, head);
  for (const stage of [1, 2, 3]) {
    const keys = Object.keys(THEMES).filter((k) => THEMES[k].stage === stage && PUZZLES.filter((p) => p.theme === k).length >= 3);
    if (!keys.length) continue;
    const card = el('div', 'card');
    card.append(el('h3', '', T`Stage ${stage}: ${Plan.STAGES[stage - 1].title}`));
    const list = el('ul', 'themes');
    for (const k of keys) {
      const pr = Teach.themeState(app.data.profile, k);
      const li = el('li');
      const text = el('div');
      const state = pr.settled ? T('Reliable') : pr.introduced ? T('Learning') : T('New');
      text.append(el('strong', '', THEMES[k].title), el('span', 'tiny', ` ${state}. ${T`${pr.solved} of ${pr.total} solved`}${pr.rate === null ? '' : T`, ${Math.round(pr.rate * 100)}% first try`}`));
      const meter = el('div', 'meter'); const fill = el('i'); fill.style.width = `${pr.total ? (pr.solved / pr.total) * 100 : 0}%`; meter.append(fill);
      text.append(meter);
      const buttons = el('div', 'row');
      const learn = el('button', 'small', T('Lesson'));
      learn.addEventListener('click', () => startTheme(k, true));
      const go = el('button', 'small', T('Practise'));
      go.addEventListener('click', () => startTheme(k, false));
      buttons.append(learn, go);
      li.append(text, buttons);
      list.append(li);
    }
    card.append(list);
    view.append(card);
  }
}
