// Starts the trainer: opens the saved progress, sets up the board, connects the controls, wakes the engine.

import { BOTS } from '../bots.js';
import { configured as cloudConfigured, openCloud } from '../cloud.js';
import * as Course from '../course.js';
import { Engine } from '../engine.js';
import { t as T } from '../i18n.js';
import { Chessground } from '../lib.js';
import * as Plan from '../plan.js';
import { openStore } from '../store.js';
import * as Teach from '../teach.js';
import { onBoardMove, syncBoard } from './board/board.js';
import { ping } from './board/pings.js';
import { askHint } from './coach/game-talk.js';
import { clearLog, lock, say } from './coach/log.js';
import { refreshQuick } from './coach/quick.js';
import { connectControls } from './controls.js';
import { app } from './core/state.js';
import { $, STANDALONE } from './core/util.js';
import { tickClock } from './game/clock.js';
import { reviewWaiting, waitingGames } from './game/import.js';
import { liveState, plyText, resumeGame, whoLeft } from './game/live.js';
import { engineDown } from './game/loop.js';
import { savingTrouble, watchCopies } from './health.js';
import { nextStep, runNextStep } from './learn/next-step.js';
import { setMode } from './learn/review.js';
import { ACCOUNT_HINT, accountError, accountPanel, refreshAccount } from './pages/account.js';
import { applyLook } from './pages/look.js';
import { openPicker, refreshChrome, route, showView } from './router.js';

function snapshot() {
  if (!app.game || app.game.over || app.game.drill || (app.game.rival && app.game.rival.kind !== 'local')) return {};
  return { game: liveState(app.game) };
}

function setUpBoard() {
  app.board = Chessground($('board'), {
    coordinates: true,
    animation: { duration: 200 },
    highlight: { lastMove: true, check: true },
    movable: { free: false, color: undefined, showDests: true, events: { after: onBoardMove } },
    premovable: { enabled: false, showDests: true, castle: true },
    draggable: { showGhost: true },
    drawable: { enabled: true, visible: true, onChange: (shapes) => {
      if (shapes.length > app.seenUserShapes && !app.asking) { const s = shapes[shapes.length - 1]; ping(s.orig, s.dest); }
      app.seenUserShapes = shapes.length;
    } },
  });
  setMode('game');
}

// His progress, from the account when there is one, otherwise from this device.
async function openProgress() {
  // On the public website a visitor who signed in before gets the account service at once; everyone else
  // starts without it, and it is only loaded if they open the account panel.
  if ((STANDALONE || globalThis.__cloudForTest) && cloudConfigured()) {
    let expected = false;
    try { expected = localStorage.getItem(ACCOUNT_HINT) === '1' || /[?&](oobCode|apiKey)=/.test(location.search); } catch { expected = false; }
    if (expected) { try { app.cloud = await openCloud(); } catch { app.cloud = null; } }
    if (app.cloud && app.cloud.user) { try { localStorage.setItem(ACCOUNT_HINT, '1'); } catch { /* asked again next time */ } }
  }
  app.store = await openStore(app.cloud);
  app.data = app.store.data;
  app.store.onTrouble(savingTrouble);
  watchCopies();
}

export async function start(saved) {
  setUpBoard();
  say({ lines: [T('Loading your progress and the engine...')] });
  app.engine = new Engine();
  await openProgress();
  applyLook();
  const unfinished = app.store.getDoc('live').catch(() => null);
  const inbox = app.store.getDoc('inbox').catch(() => null);
  refreshChrome();

  connectControls();
  refreshQuick();
  setInterval(tickClock, 200);
  window.addEventListener('hashchange', route);
  // Ask the browser not to clear what the standalone copy saves on this device.
  if (STANDALONE) { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch { /* not supported */ } }
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(snapshot);
  if (window.claude && window.claude.use) {
    window.claude.use('sample').then((s) => { if (s) { app.ai = s; $('ask-input').placeholder = askHint(); } }).catch(() => {});
  }

  // The page the visitor asked for opens now; the engine may still be loading, and what needs it waits for it.
  route();
  try { await app.engine.ready; } catch { clearLog(); location.hash = 'play'; showView('board'); engineDown(); return; }
  const early = Boolean(app.game || app.review || app.replay || app.opening || app.importing); // something was started while the engine loaded: leave it alone
  if (!early) clearLog();

  const g = saved && saved.game;
  const live = await unfinished;
  const waiting = waitingGames(await inbox);
  app.waitingNow = waiting;
  applyLook();
  if (early) {
    refreshQuick();
  } else if (resumable(g)) {
    resumeGame(g, T('The page was updated, so your game was restored.'));
  } else {
    welcome(live, waiting);
  }
  route();
  if (STANDALONE) standaloneNotices();
  refreshAccount();
  if ($('account-btn')) $('account-btn').addEventListener('click', () => accountPanel());
  if (app.cloud && app.cloud.needEmail) accountPanel(T('Type the email address the link was sent to, to finish signing in.'), true);
  else if (app.cloud && app.cloud.linkError) accountPanel(accountError(app.cloud.linkError));
}

const resumable = (x) => x && Array.isArray(x.moves) && x.moves.length > 0 && BOTS[x.botIndex];

// The coach's first words: where he stands, what is waiting for him, and what comes next.
function welcome(live, waiting) {
  syncBoard();
  const first = app.data.games.list.length === 0;
  const due = Plan.dueCards(app.data.deck.cards).length;
  const lines = first
    ? [T('I teach by asking first. At the key moments I ask what their move changed and you answer by tapping the board. Each new idea starts with a short lesson and an example.'), T('I show before I tell. Say "show me", ask "what happens next", or type a line of moves in your own words, and I play it on the board. Hint gives a nudge first and the move only on the fourth ask. Ping asks about any piece by pointing at it.')]
    : [T`You are on stage ${Math.min(app.data.profile.stage, Plan.STAGES.length)}. ${due ? T`${due} of your own mistakes are due for review: do those first.` : T('Nothing is due for review.')}`, ...Teach.briefing(app.data).slice(0, 2)];
  if (resumable(live)) app.leftGame = live;
  if (resumable(live)) lines.push(T`You left a game against ${whoLeft(live)} unfinished.`, plyText(live.moves.length));
  if (waiting.length) lines.push(waiting.length === 1 ? T('One game you played elsewhere is waiting for me to review.') : T`${waiting.length} games you played elsewhere are waiting for me to review.`);
  if (Course.current(app.data.profile)) lines.push(T('We go one step at a time: each step is a single fundamental, and it has to be solid before the next one opens. Full games come after the fundamentals and your three openings. Free play is there whenever you want it, and there I say nothing unless you ask.'));
  else if (first && !resumable(live)) lines.push(T('By default I run the session: your mistakes, a few puzzles, then a game against the bot at your level. Free play lets you pick any bot.'));
  say({
    title: first && !resumable(live) ? T('Welcome') : T('Welcome back'),
    lines: [...lines, T`Next on your plan: ${nextStep().label}.`],
    actions: [
      ...(resumable(live) ? [{ label: T('Resume that game'), primary: true, fn: (b, row) => { lock(row); resumeGame(live, T('Game restored. It is the same position you left.')); } }] : []),
      ...(waiting.length ? [{ label: waiting.length === 1 ? T('Review my game') : T`Review my ${waiting.length} games`, primary: !resumable(live), fn: (b, row) => { lock(row); reviewWaiting(waiting); } }] : []),
      { label: T('Start training'), primary: !resumable(live) && !waiting.length, fn: runNextStep },
      { label: T('Free play'), fn: () => openPicker('free') },
    ],
  });
}

// The standalone copy says once when it is ready to run offline, and confirms a restored backup.
function standaloneNotices() {
  try {
    if (sessionStorage.getItem('chess-trainer-restored') === '1') {
      sessionStorage.removeItem('chess-trainer-restored');
      say({ tone: 'good', lines: [T('Progress restored from your backup.')] });
    }
  } catch { /* no session storage */ }
  const told = () => {
    try { if (localStorage.getItem('chess-trainer-offline-told')) return; localStorage.setItem('chess-trainer-offline-told', '1'); } catch { return; }
    say({ tone: 'good', lines: [T('Saved for offline use. From now on this opens with no internet on this device.')] });
  };
  if (window.__offline === 'ready') told(); else document.addEventListener('offline-ready', told, { once: true });
}
