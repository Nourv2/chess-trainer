// Connects the page's buttons, keys and boxes to what they do. Called once, by start().

import { BOTS } from '../bots.js';
import { t as T } from '../i18n.js';
import { peek } from './board/board.js';
import { bestReply, endTell, refreshShow, showFrame } from './board/demo.js';
import { ping, setPing, squareAt } from './board/pings.js';
import { askCoach, askLocal, clearThought } from './coach/ai.js';
import { gameAsk, gameQuestion } from './coach/game-talk.js';
import { pingKey, say, youSay } from './coach/log.js';
import { quick } from './coach/quick.js';
import { showRequest } from './coach/show-me.js';
import { closeDialog, keepTab, openDialog, watchDialogs } from './core/dialogs.js';
import { app } from './core/state.js';
import { $, STANDALONE } from './core/util.js';
import { onChanged, onFlip, onHint, onResign, onUndo } from './game/controls.js';
import { listOutside, startImport } from './game/import.js';
import { newGame } from './game/loop.js';
import { exitReplay, showStep } from './game/replay.js';
import { wireRival } from './game/rival.js';
import { runNextStep } from './learn/next-step.js';
import { exitReview, missedCard, nextCard, ofPuzzles, revealAnswer } from './learn/review-answer.js';
import { nextDepthRun } from './openings/depth-run.js';
import { openingHint, watchLine } from './openings/learn.js';
import { explainOpening, openAsk } from './openings/opening-name.js';
import { nextSurprise } from './openings/surprise.js';
import { renderPlan } from './pages/plan.js';
import { keepAwake, leaveBoard, openPicker, route, showPickPane, showView } from './router.js';

export function connectControls() {
  boardButtons();
  leavingButtons();
  storyButtons();
  newGameMenu();
  importDialog();
  questionBox();
  wireRival();
  watchDialogs();
  document.addEventListener('keydown', onKey);
  pageLife();
}

// Under the board: help, undo, the answer to an exercise, stepping through a replay, pointing at squares.
function boardButtons() {
  $('btn-hint').addEventListener('click', onHint);
  $('btn-changed').addEventListener('click', onChanged);
  $('btn-undo').addEventListener('click', onUndo);
  $('btn-flip').addEventListener('click', onFlip);
  $('btn-resign').addEventListener('click', onResign);
  $('btn-new').addEventListener('click', () => openPicker('plan'));
  $('btn-answer').addEventListener('click', () => { if (app.opening) openingHint(true); else revealAnswer(); });
  $('btn-skip').addEventListener('click', () => {
    if (app.opening && app.opening.deep) { if (app.opening.deep.tree && app.opening.phase !== 'load') nextDepthRun(app.opening); return; }
    if (app.opening && app.opening.sur) { if (app.opening.phase === 'play') app.opening.sur.n += 1; nextSurprise(); return; }
    if (app.opening) { if (app.opening.k + 1 < app.opening.queue.length) { app.opening.k += 1; watchLine(); } else exitReview(false); return; }
    if (app.review && !app.review.done && !app.review.asked) { missedCard(app.review); app.review.done = true; nextCard(); } else nextCard();
  });
  $('btn-prev').addEventListener('click', () => app.replay && showStep(app.replay.i - 1));
  $('btn-next').addEventListener('click', () => app.replay && showStep(app.replay.i + 1));
  $('btn-close').addEventListener('click', exitReplay);
  $('btn-ping').addEventListener('click', () => { if (!app.asking) setPing($('ping-layer').hidden); });
  let pingFrom = null;
  $('ping-layer').addEventListener('pointerdown', (e) => { pingFrom = squareAt(e); e.preventDefault(); });
  $('ping-layer').addEventListener('pointerup', (e) => {
    const to = squareAt(e);
    const from = pingFrom;
    pingFrom = null;
    if (!from) return;
    if (app.asking) { app.asking.tap(from); return; } // the coach asked a question: a tap is the answer
    setPing(false);
    ping(from, to);
  });
  for (const b of document.querySelectorAll('.quick button[data-q]')) b.addEventListener('click', () => quick(b.dataset.q));
  $('opening-chip').addEventListener('click', () => explainOpening());
  $('ask-toggle').addEventListener('click', () => { const open = !document.querySelector('.coach').classList.contains('ask-open'); openAsk(open); if (open) $('ask-input').focus(); });
  $('coach-size').addEventListener('click', () => {
    const tall = document.querySelector('.coach').classList.toggle('tall');
    $('coach-size').setAttribute('aria-pressed', String(tall));
    $('coach-size').setAttribute('aria-label', tall ? T('Make the coach panel shorter') : T('Make the coach panel taller'));
    const last = $('log').lastElementChild; if (last) last.scrollIntoView({ block: 'nearest' });
  });
  // Middle-click a square to ping it.
  $('board').parentElement.addEventListener('mousedown', (e) => {
    if (e.button !== 1) return;
    e.preventDefault();
    const sq = squareAt(e);
    if (!sq) return;
    if (app.asking) app.asking.tap(sq); else ping(sq);
  });
}

function leavingButtons() {
  $('btn-exit').addEventListener('click', () => { if (app.review && app.review.source !== 'puzzles' && ofPuzzles(app.review)) leaveBoard(); else if (app.opening && app.opening.deep) { const { id } = app.opening.op; exitReview(false); location.hash = `opening-${id}`; } else exitReview(false); });
  $('btn-leave').addEventListener('click', leaveBoard);
  document.querySelector('[data-tab=puzzles]').addEventListener('click', () => { if (app.mode === 'review' && app.review && ofPuzzles(app.review)) exitReview(false); if (location.hash === '#puzzles') route(); });
}

// The strip that appears while the board is showing something.
function storyButtons() {
  $('show-back').addEventListener('click', () => { if (app.demo) { app.demo.playing = false; showFrame(app.demo.i - 1); } });
  $('show-next').addEventListener('click', () => { if (app.demo) { app.demo.playing = false; showFrame(app.demo.i + 1); } });
  $('show-play').addEventListener('click', () => {
    if (!app.demo) return;
    if (app.demo.playing) { app.demo.playing = false; clearTimeout(app.demo.timer); refreshShow(); return; }
    app.demo.playing = true;
    showFrame(app.demo.i >= app.demo.frames.length - 1 ? 0 : app.demo.i + 1);
  });
  $('show-close').addEventListener('click', () => endTell());
  $('show-reply').addEventListener('click', bestReply);
}

function newGameMenu() {
  $('pick-bot').addEventListener('change', () => { $('pick-blurb').textContent = BOTS[Number($('pick-bot').value)].blurb; });
  $('pick-cancel').addEventListener('click', () => { $('modal').hidden = true; });
  $('pick-plan').addEventListener('click', () => { app.pickKind = 'plan'; showPickPane(); });
  $('pick-free').addEventListener('click', () => { app.pickKind = 'free'; showPickPane(); });
  $('pick-start').addEventListener('click', () => {
    $('modal').hidden = true;
    if (app.pickKind === 'plan') { runNextStep(); return; }
    app.data.profile.color = $('pick-color').value;
    app.data.profile.settings.freeStyle = $('pick-style').value;
    app.data.profile.settings.freeClock = Number($('pick-clock').value) || 0;
    app.store.save('profile');
    if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
    location.hash = 'play';
    showView('board');
    newGame({ botIndex: Number($('pick-bot').value), color: app.data.profile.color, free: true, style: app.data.profile.settings.freeStyle, clock: app.data.profile.settings.freeClock });
  });
  $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) $('modal').hidden = true; });
}

function importDialog() {
  $('import-modal').addEventListener('click', (e) => { if (e.target === $('import-modal')) $('import-modal').hidden = true; });
  $('import-cancel').addEventListener('click', () => { $('import-modal').hidden = true; });
  $('import-start').addEventListener('click', startImport);
  $('cc-get').addEventListener('click', listOutside);
  $('cc-user').value = app.data.profile.settings.outsideName || '';
  $('import-file').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) $('import-text').value = (await f.text()).slice(0, 400000);
    e.target.value = '';
  });
}

function questionBox() {
  $('ask').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('ask-input').value.trim();
    if (!q) { // Enter in the empty box presses the main button, as it does anywhere else
      const main = app.dockRow && app.dockRow.querySelector('button.primary:not(:disabled)');
      if (main) main.click();
      return;
    }
    $('ask-input').value = '';
    if (document.body.classList.contains('rushing') && app.review && !app.review.ended) { youSay(q); say({ lines: [T('No help during a run. Ask me when it is over.')] }); return; }
    // About the game that has just ended: the answer is shown on the board.
    const about = app.pendingThought ? null : gameQuestion(q);
    if (about) { gameAsk(q, about); return; }
    if (!app.pendingThought && showRequest(q)) return;
    if (!app.ai) { askLocal(q); return; }
    const rec = app.pendingThought;
    clearThought();
    askCoach(q, rec ? { intent: 'thinking', rec } : {});
  });
}

// The phone's own behaviour: the screen lock, sound after a pause, the keyboard, storage.
function pageLife() {
  document.addEventListener('visibilitychange', () => { keepAwake(); if (document.visibilityState === 'visible' && app.audio && app.audio.state !== 'running') app.audio.resume().catch(() => {}); });
  // An iPhone can leave the page pushed up after its keyboard closes.
  document.addEventListener('focusout', (e) => { if (e.target.matches && e.target.matches('input,textarea,select')) setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('input,textarea,select')) window.scrollTo(0, 0); }, 60); });
  // Ask the browser not to clear the progress when the device runs low on space.
  if (STANDALONE && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

const KEYS = { h: 'btn-hint', w: 'btn-changed', u: 'btn-undo', f: 'btn-flip', n: 'btn-new' };
function onKey(e) {
  if ((e.metaKey || e.ctrlKey || e.altKey) && !(app.rebinding && ['Control', 'Alt'].includes(e.key))) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (app.rebinding) {
    e.preventDefault();
    app.rebinding = false;
    const taken = k in KEYS || k.startsWith('Arrow') || ['Escape', 'Enter', 'Tab'].includes(k);
    if (!taken && (k.length === 1 || ['Shift', 'Control', 'Alt'].includes(k))) { app.data.profile.settings.pingKey = k; app.store.save('profile'); }
    if (!$('view-plan').hidden) renderPlan();
    return;
  }
  const dialog = openDialog();
  if (dialog) { if (k === 'Escape') { e.preventDefault(); closeDialog(dialog); } else if (k === 'Tab') keepTab(e, dialog); return; }
  if (k === 'Escape' && app.demo && $('modal').hidden && $('import-modal').hidden) { e.preventDefault(); endTell(); return; } // also from the question box
  // The arrow keys step through what the board is showing, also from the question box while it is empty.
  if (app.demo && (k === 'ArrowRight' || k === 'ArrowLeft') && e.target.id === 'ask-input' && !e.target.value) { e.preventDefault(); $(k === 'ArrowRight' ? 'show-next' : 'show-back').click(); return; }
  if (e.target.matches && e.target.matches('input, select, textarea')) return;
  if (k === 'Escape') { $('modal').hidden = true; $('import-modal').hidden = true; if (!app.asking) setPing(false); if (app.demo) endTell(); return; }
  if (!$('modal').hidden || !$('import-modal').hidden || $('view-board').hidden) return;
  if (app.demo && k === 'ArrowRight') { e.preventDefault(); $('show-next').click(); return; }
  if (app.demo && k === 'ArrowLeft') { e.preventDefault(); $('show-back').click(); return; }
  if (app.demo && k === ' ' && pingKey() !== ' ') { e.preventDefault(); $('show-play').click(); return; }
  if (k === 'Enter' && app.dockRow && !(e.target.closest && e.target.closest('button, a'))) {
    const main = app.dockRow.querySelector('button.primary:not(:disabled)');
    if (main) { e.preventDefault(); main.click(); return; }
  }
  if (document.body.classList.contains('rushing')) return; // hint, ping and flip are off in a rush, on the keyboard too
  if (k === pingKey()) { if (!$('btn-ping').hidden && !app.asking) { e.preventDefault(); setPing($('ping-layer').hidden); } return; }
  if (app.mode === 'replay' && app.replay && k === 'ArrowRight') { e.preventDefault(); showStep(app.replay.i + 1); return; }
  if (app.mode === 'replay' && app.replay && k === 'ArrowLeft') { e.preventDefault(); showStep(app.replay.i - 1); return; }
  if (app.mode === 'game' && app.game && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); const n = app.game.chess.history().length; peek((app.peekAt == null ? n : app.peekAt) + (k === 'ArrowLeft' ? -1 : 1)); return; }
  const id = KEYS[k];
  if (app.demo && id !== 'btn-flip') return; // while the board is showing something, its own keys are the only ones
  if (id && !$(id).hidden && !e.repeat) { e.preventDefault(); $(id).click(); }
}
