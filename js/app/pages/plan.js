// Draws the page that is open: home, learn, games, progress or settings. Only the cards of that page are made.

import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import * as Plan from '../../plan.js';
import { app } from '../core/state.js';
import { $, el } from '../core/util.js';
import { bandCard, checkupCard, levelCard, nextCardOf } from '../learn/checkup.js';
import { courseCard } from '../learn/course-run.js';
import { nextStep } from '../learn/next-step.js';
import { accountsOn } from './account.js';
import { realGamesCard, statsCard } from './games.js';
import { homeBlocks, noticedCard, pageHead, recentGames } from './home.js';
import { allPassedCard, drillsCard, stageCards, todayCard, wordsCard } from './learn.js';
import { lookCard } from './look.js';
import { methodCard } from './method.js';
import { progressBlocks } from './progress.js';
import { saveCard } from './save-card.js';
import { aboutLine, accountCard, coachSettingsCard, legalLinks, problemCard } from './settings.js';

export function renderPlan() {
  const view = $('view-plan');
  const open = view.dataset.page || 'home';
  const { stage, level } = app.data.profile;
  const onCourse = Boolean(Course.current(app.data.profile));
  // [page, card or cards, only there]: the page 'all' (#plan) shows everything that is not marked as belonging to one page only.
  const cards = [
    ['home', homeBlocks, true],
    ['home', noticedCard],
    ['home', () => recentGames(5), true],

    ['learn', () => pageHead(T('Learn'), T('One idea at a time. Each is practised until it is solid, then the next one opens.')), true],
    ['all', todayCard],
    level && ['learn', () => [nextCardOf(nextStep()), bandCard(), checkupCard()], true],
    ['learn', levelCard, true],
    [level ? 'all' : 'learn', courseCard],
    onCourse && !level && ['learn', () => el('p', 'tiny after-course', T('After the course: the stages below are for full games. They open once the last step above is passed.'))],
    [level ? 'all' : 'learn', stageCards],
    stage > Plan.STAGES.length && ['learn', allPassedCard],
    ['learn', drillsCard],
    ['learn', methodCard],
    ['learn', wordsCard],

    ['games', () => pageHead(T('Your games'), T('Every game you finish is kept here with its report.')), true],
    ['games', realGamesCard],
    ['games', statsCard],

    ['progress', progressBlocks, true],

    ['settings', () => pageHead(T('Settings'), T('How the coach behaves, how the board looks, and where your progress is kept.')), true],
    accountsOn() && ['settings', accountCard, true],
    ['settings', lookCard, true],
    ['settings', saveCard],
    ['settings', coachSettingsCard],
    ['settings', problemCard],
    ['settings', aboutLine],
    document.documentElement.dataset.site === 'public' && ['settings', legalLinks],
  ];
  view.replaceChildren(...cards.filter(Boolean).filter(([page, , alone]) => (open === 'all' ? !alone : page === open)).flatMap(([, make]) => make()));
}
