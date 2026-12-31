// Which page is open: the address (#home, #puzzles, #opening-italian...), the tabs and their badges, the menu for a new game.

import { BOTS } from '../bots.js';
import { t as T } from '../i18n.js';
import * as Plan from '../plan.js';
import { setStatus } from './board/board.js';
import { clearLog, drawAgain, say } from './coach/log.js';
import { closeDialog, openDialog } from './core/dialogs.js';
import { app } from './core/state.js';
import { $, STANDALONE, el } from './core/util.js';
import { resumeAction } from './game/live.js';
import { newGame } from './game/loop.js';
import { joinFriend } from './game/rival.js';
import { renderFamous } from './learn/famous.js';
import { nextStep } from './learn/next-step.js';
import { exitReview, ofPuzzles } from './learn/review-answer.js';
import { showOpening } from './openings/opening-name.js';
import { clearOpeningPage, renderOpening, renderOpenings } from './openings/page.js';
import { openReviewTab } from './pages/account.js';
import { PAGES } from './pages/look.js';
import { renderPlan } from './pages/plan.js';
import { renderPuzzles } from './pages/puzzles.js';

export function showView(name) {
  const back = name === 'board' && $('view-board').hidden;
  if (name !== 'board' && app.board) app.board.state.drawable.autoShapes = []; // nothing to draw on a board that is off the screen; coachShapes keeps them
  $('view-board').hidden = name !== 'board';
  $('view-plan').hidden = name !== 'plan';
  $('view-puzzles').hidden = name !== 'puzzles';
  $('view-report').hidden = name !== 'report';
  $('view-openings').hidden = name !== 'openings';
  if (name !== 'openings') clearOpeningPage();
  document.body.dataset.view = name;
  document.body.classList.remove('resulted');
  if (name !== 'board') lastPage = (location.hash || '#home').slice(1) || 'home';
  keepAwake();
  if (name === 'board') document.body.dispatchEvent(new Event('chessground.resize'));
  // Arrows set while the board was still off the screen were measured on a board without a size: draw them on the real one.
  if (back) requestAnimationFrame(() => requestAnimationFrame(drawAgain));
}

// On a phone the bar of pages makes room for the board while one is open; this arrow leads back to the page he came from.
let lastPage = 'home';
export function leaveBoard() {
  if (app.mode === 'review' && app.review && ofPuzzles(app.review)) { const to = app.review.source === 'famous' ? 'famous' : 'puzzles'; exitReview(false); location.hash = to; return; }
  location.hash = lastPage;
}
// The screen stays on while a board is open: thinking for two minutes should not end in a dark phone.
let awake = null;
let waking = false;
export async function keepAwake() {
  const want = document.body.dataset.view === 'board' && document.visibilityState === 'visible';
  try {
    if (want && !awake && !waking && navigator.wakeLock) {
      waking = true; let lock = null;
      try { lock = await navigator.wakeLock.request('screen'); } finally { waking = false; }
      if (document.body.dataset.view !== 'board') { await lock.release(); return; } // he has left the board meanwhile
      awake = lock; lock.addEventListener('release', () => { if (awake === lock) awake = null; });
    }
    else if (!want && awake) { const w = awake; awake = null; await w.release(); }
  } catch { awake = null; /* not allowed here, or the battery is low */ }
}

export function route() {
  app.rebinding = false;
  const open = openDialog(); if (open && open.dataset.at !== undefined && open.dataset.at !== location.hash) closeDialog(open); // the browser's Back button
  const hash = (location.hash || '#home').slice(1);
  const light = (tab) => { for (const a of document.querySelectorAll('.tabs a')) a.classList.toggle('on', a.dataset.tab === tab); };
  const invite = STANDALONE ? /^join=([a-z0-9]{6,40})$/.exec(hash) : null; // a friend's invite link, opened fresh or pasted into this tab
  if (invite) { light('play'); joinFriend(invite[1]); return; }
  if (hash === 'report' && app.reportIds) { light('games'); showView('report'); return; }
  const one = /^opening-([a-z0-9]+)$/.exec(hash);
  if (hash === 'openings' || one) { light('openings'); showView('openings'); if (one) renderOpening(one[1]); else renderOpenings(); return; }
  const tab = ['plan', 'review', 'puzzles', ...PAGES].includes(hash) ? hash : 'play';
  light({ review: 'puzzles', plan: 'home', progress: 'games' }[tab] || tab);
  const inPuzzles = app.mode === 'review' && app.review && ofPuzzles(app.review);
  if (tab === 'plan' || PAGES.includes(tab)) {
    const view = $('view-plan');
    const moved = view.dataset.page !== (tab === 'plan' ? 'all' : tab) || view.hidden;
    view.dataset.page = tab === 'plan' ? 'all' : tab; // 'plan' is every card on one page
    renderPlan(); showView('plan');
    if (moved) document.querySelector('main').scrollTop = 0;
    return;
  }
  if (hash === 'famous') { light('puzzles'); if (inPuzzles) exitReview(false); location.hash = 'famous'; renderFamous(); showView('puzzles'); return; }
  if (tab === 'puzzles') { if (inPuzzles) showView('board'); else { const moved = $('view-puzzles').hidden || lastPage !== 'puzzles'; renderPuzzles(); showView('puzzles'); if (moved) document.querySelector('main').scrollTop = 0; } return; }
  if (tab === 'review') { if (app.mode === 'review' && app.review && !inPuzzles) showView('board'); else { if (inPuzzles) exitReview(false); openReviewTab(); } return; }
  showView('board');
  if (app.mode === 'review' && app.review && (app.review.source === 'deck' || inPuzzles)) exitReview(false);
  if (app.mode === 'game' && !app.game && !app.dockRow) offerGame();
}

function startActions() {
  const bot = BOTS[app.data.profile.bot];
  return [
    ...(app.leftGame ? [resumeAction()] : []),
    { label: T`Play ${bot.name} (${bot.elo})`, primary: !app.leftGame, fn: () => newGame({ botIndex: app.data.profile.bot, color: 'r', free: true, style: 'steady', clock: 0 }) },
    { label: T('Choose an opponent'), fn: () => openPicker('free') },
  ];
}
export function offerGame() {
  clearLog();
  $('top-name').textContent = T('No game yet'); setStatus('');
  document.body.classList.add('nogame');
  say({ title: T('Ready for a game?'), lines: [T('Start right away, or pick the opponent, the colour and the clock yourself.')], actions: startActions() });
}

export function refreshChrome() {
  const due = Plan.dueCards(app.data.deck.cards).length;
  const badge = $('due-badge');
  badge.hidden = due === 0;
  badge.textContent = String(due);
  const s = app.data.profile.stage;
  $('stage-chip').textContent = s > Plan.STAGES.length ? T('All stages passed') : T`Stage ${s}: ${Plan.STAGES[s - 1].title}`;
  $('kind-chip').textContent = app.mode === 'replay' ? T('Replay') : app.mode === 'review' ? (app.opening ? T('Opening') : app.review && ofPuzzles(app.review) ? T('Puzzles') : T('Review')) : app.game ? (app.game.drill ? (app.game.drill.group === 'task' ? T('Exercise') : T('Drill')) : app.game.mini ? T('Exercise') : app.game.free ? T('Free play') : T('Training')) : '';
  $('kind-chip').hidden = !$('kind-chip').textContent;
  if (app.mode === 'review' || (app.mode === 'game' && (!app.game || app.game.drill))) showOpening(null);
  else if (app.mode === 'game' && app.game) showOpening(app.game.opening || null);
}

export function openPicker(kind) {
  app.pickKind = kind === 'free' ? 'free' : 'plan';
  const sel = $('pick-bot');
  sel.replaceChildren();
  BOTS.forEach((b, i) => {
    const o = el('option', '', `${b.name} (${b.elo})${i === app.data.profile.bot ? T(' \u2013 your level') : ''}`);
    o.value = String(i);
    sel.append(o);
  });
  sel.value = String(app.data.profile.bot);
  $('pick-color').value = app.data.profile.color || 'w';
  $('pick-style').value = app.data.profile.settings.freeStyle || 'steady';
  $('pick-clock').value = String(app.data.profile.settings.freeClock || 0);
  $('pick-blurb').textContent = BOTS[app.data.profile.bot].blurb;
  showPickPane();
  $('modal').hidden = false;
}

export function showPickPane() {
  $('pick-plan').setAttribute('aria-pressed', String(app.pickKind === 'plan'));
  $('pick-free').setAttribute('aria-pressed', String(app.pickKind === 'free'));
  $('pane-plan').hidden = app.pickKind !== 'plan';
  $('pane-free').hidden = app.pickKind !== 'free';
  const label = nextStep().label;
  $('plan-next').textContent = T`Next: ${label}.`;
  $('pick-start').textContent = app.pickKind === 'plan' ? T('Start') : T('Play');
}
