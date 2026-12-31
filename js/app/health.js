// What happens when something goes wrong: progress that is not being saved, a second open copy, a start that fails.

import { t as T } from '../i18n.js';
import { app } from './core/state.js';
import { $, el } from './core/util.js';
import { start } from './start.js';

// A strip above the page (never over a board) when progress is not being kept as it should.
export function savingTrouble(what) {
  const strip = $('save-strip'); strip.hidden = !what; strip.replaceChildren(); if (!what) return;
  strip.append(el('span', '', what === 'full' ? T('This device has no room to save, or does not allow it. What you do now is lost when you close the page.')
    : what === 'away' ? T('Your account could not be reached. You see the last progress kept on this device; what you do now is added when the connection is back.')
      : T('Not saved to your account yet. It is kept on this device and I keep trying.')));
  const b = el('button', 'small', what === 'full' ? T('Copy my save') : T('Try again'));
  b.addEventListener('click', () => { if (what === 'full') { location.hash = 'settings'; setTimeout(() => { const c = $('save-card'); if (c) c.scrollIntoView({ block: 'center' }); }, 300); } else location.reload(); });
  strip.append(b);
}

// The trainer may be open twice, or on two devices with one account. When he comes back to a page that has been
// overtaken by the other one, it is loaded again, so that old progress never replaces newer progress.
export function watchCopies() {
  let busy = false;
  const look = async () => {
    if (busy || document.visibilityState !== 'visible') return;
    busy = true;
    let old = false; try { old = await app.store.outdated(); } catch { old = false; }
    if (old && document.visibilityState === 'visible') {
      let last = 0; try { last = Number(sessionStorage.getItem('chess-trainer-again')) || 0; sessionStorage.setItem('chess-trainer-again', String(Date.now())); } catch { /* no session storage */ }
      if (Date.now() - last > 20000) { location.reload(); return; }
    }
    busy = false;
  };
  document.addEventListener('visibilitychange', look);
  window.addEventListener('focus', look);
}

// Errors that nothing in the trainer caught. They are kept on this device only, so he can copy them into a problem report.
const ERRORS_KEY = 'chess-trainer-errors';
export function pastErrors() { try { return JSON.parse(localStorage.getItem(ERRORS_KEY)) || []; } catch { return []; } }
function noteError(error, where) {
  const text = String((error && (error.stack || error.message)) || error).slice(0, 600);
  const all = pastErrors(); const last = all[all.length - 1];
  if (last && last.text === text) { last.times += 1; last.t = new Date().toISOString(); } else all.push({ t: new Date().toISOString(), times: 1, page: location.hash, mode: app.mode, where, text });
  try { localStorage.setItem(ERRORS_KEY, JSON.stringify(all.slice(-10))); } catch { /* no room: it is still in the console */ }
}
export function watchErrors() {
  window.addEventListener('error', (e) => { if (e.error) noteError(e.error, 'error'); });
  window.addEventListener('unhandledrejection', (e) => noteError(e.reason, 'promise'));
}
export const problemReport = () => JSON.stringify({ app: 'chess-trainer', browser: navigator.userAgent, screen: `${innerWidth}x${innerHeight}`, language: document.documentElement.lang, engine: app.engine && app.engine.kind, errors: pastErrors() }, null, 1);

// If the page cannot start on what is saved here, there is always a way out that loses nothing.
export function begin(saved) { return start(saved).catch((e) => { console.error(e); noteError(e, 'start'); rescue(); }); }
function rescue() {
  const box = el('div', 'card rescue'); box.id = 'rescue';
  box.append(el('h2', '', T('The trainer could not start')), el('p', '', T('Something in the saved progress on this device may be damaged. Try again first. If that does not help, download the progress, then start fresh.')));
  const row = el('div', 'row'); const b = (label, cls, fn) => { const x = el('button', cls, label); x.addEventListener('click', fn); row.append(x); };
  b(T('Try again'), 'accent', () => location.reload());
  if (app.store) {
    app.store.before().then((old) => { if (old) b(T('Go back to the save I had before'), '', async () => { if (await app.store.replaceAll(old).catch(() => false)) location.reload(); }); }).catch(() => {});
    b(T('Download the progress'), '', () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([app.store.exportAll()], { type: 'application/json' })); a.download = 'chess-trainer-progress.json'; document.body.append(a); a.click(); a.remove(); });
    let sure = false;
    b(T('Start fresh'), '', async (e) => { if (!sure) { sure = true; e.target.textContent = T('Start fresh: press again'); return; } if (await app.store.replaceAll({ profile: { settings: {} }, games: { list: [] }, deck: { cards: [] } }).catch(() => false)) location.reload(); });
  }
  document.body.dataset.view = 'home'; for (const x of document.querySelectorAll('.boot')) x.remove();
  box.append(row); document.querySelector('main').prepend(box);
  for (const v of document.querySelectorAll('main > section, main > .board-view')) v.hidden = true;
}
