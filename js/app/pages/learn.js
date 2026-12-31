// The cards of the Learn page.

import { BOTS } from '../../bots.js';
import * as Course from '../../course.js';
import { L as W, lang, t as T } from '../../i18n.js';
import * as Openings from '../../openings.js';
import * as Plan from '../../plan.js';
import { app } from '../core/state.js';
import { el } from '../core/util.js';
import { fold } from '../learn/checkup.js';
import { drillList } from '../learn/drill-demo.js';
import { nextStep, runNextStep } from '../learn/next-step.js';
import { openPicker } from '../router.js';

export function todayCard() {
  const onCourse = Boolean(Course.current(app.data.profile));
  const stageNow = app.data.profile.stage;
  const today = el('div', 'card');
  today.append(el('h2', '', T('Today')));
  const step = nextStep();
  today.append(el('p', '', T`Next on your plan: ${step.label}.`));
  const order = el('p', 'tiny', onCourse ? T('One step at a time. The step is repeated until it is solid, then the next one opens.') : T`Each day runs in this order: your own mistakes that are due, ${Plan.DAILY_PUZZLES} puzzles for your stage, then games against ${BOTS[app.data.profile.bot].name} (${BOTS[app.data.profile.bot].elo}) with the key moments replayed after each. Puzzles done today: ${Plan.today(app.data.profile).puzzles}.`);
  const go = el('button', 'accent', T('Start'));
  go.addEventListener('click', runNextStep);
  const row = el('div', 'row'); row.append(go);
  const freeBtn = el('button', '', T('Free play instead'));
  freeBtn.addEventListener('click', () => openPicker('free'));
  row.append(freeBtn);
  today.append(order, row);
  if (stageNow === 3) today.append(el('p', 'tiny', T('On this stage, also run each checkmate drill below.')));
  return today;
}

// The five stages of full games: passed, the one he is on with what it asks, and what comes later.
function stageCard(s, stageNow) {
  const state = s.id < stageNow ? 'done' : s.id === stageNow ? 'now' : 'locked';
  const card = el('div', `card stage ${state}`);
  const head = el('div', 'stage-head');
  head.append(el('h3', '', T`Stage ${s.id}: ${s.title}`), el('span', 'chip', state === 'done' ? T('Passed') : state === 'now' ? T('You are here') : T('Later')));
  card.append(head, el('p', '', s.goal));
  if (state === 'now') {
    card.append(el('p', 'tiny', s.why), el('p', '', T`Habit: ${s.habit}`), el('p', 'tiny', T`Opponents for this stage: bots rated ${s.bots[0]} to ${s.bots[1]}.`));
    const list = el('ul', 'gates');
    for (const g of Plan.gatesFor(s.id, app.data)) {
      const li = el('li');
      const label = el('span', '', g.label);
      if (g.note) label.append(el('span', 'tiny', ` (${g.note})`));
      li.append(el('span', `tick${g.ok ? ' ok' : ''}`, g.ok ? '\u2713' : '\u25CB'), label, el('span', 'now', `${g.now} / ${g.target}`));
      list.append(li);
    }
    card.append(list);
    if (s.id === 3) card.append(el('p', 'tiny', T('The drills for this stage are in the Drills card below.')));
  }
  return card;
}
export function stageCards() {
  const stageNow = app.data.profile.stage;
  return Plan.STAGES.map((s) => stageCard(s, stageNow));
}
export function allPassedCard() {
  const done = el('div', 'card');
  done.append(el('h3', '', T('All stages passed')), el('p', '', T('Time to play people. Play unassisted rapid games, then bring the positions you lost back here.')));
  return done;
}

export function drillsCard() {
  const drills = el('div', 'card');
  drills.append(fold(T`Drills: ${Plan.DRILLS.length}`, drillList()));
  return drills;
}

// Chess words: type to find one.
export function wordsCard() {
  const words = el('div', 'card');
  const wordsBox = fold(T('Chess words')); words.append(wordsBox);
  wordsBox.append(el('p', 'tiny', T`${Openings.GLOSSARY.length} terms players and commentators use. The coach names openings during a game; tap the name above his messages for what it is about.`));
  const find = el('input'); find.type = 'search'; find.placeholder = T('Type a word: fork, gambit, zugzwang\u2026'); find.className = 'find'; find.setAttribute('aria-label', T('Find a chess word'));
  const found = el('div', 'words');
  const showWords = () => {
    const q = find.value.trim().toLowerCase();
    found.replaceChildren();
    const hits = Openings.GLOSSARY.filter(([t, also]) => !q || t.includes(q) || T(t).includes(q) || also.some((a) => a.includes(q)));
    for (const [t, , meaning] of hits.slice(0, q ? 12 : 6)) { const p = el('p'); p.append(el('strong', '', `${W.cap(T(t))}${lang === 'en' ? '' : ` (${t})`}. `), document.createTextNode(meaning)); found.append(p); }
    if (!hits.length) found.append(el('p', 'tiny', T('Not in my list. Ask in the box under the coach.')));
    else if (!q) found.append(el('p', 'tiny', T`And ${hits.length - 6} more: type to search.`));
  };
  find.addEventListener('input', showWords);
  showWords();
  wordsBox.append(find, found);
  return words;
}
