// The cards of the Settings page.

import { configured as cloudConfigured } from '../../cloud.js';
import { t as T } from '../../i18n.js';
import { pingKey } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, STANDALONE, el } from '../core/util.js';
import { pastErrors, problemReport } from '../health.js';
import { accountPanel } from './account.js';
import { applyLook } from './look.js';
import { backupProgress, restoreProgress } from './save-card.js';

// The switches for how the coach behaves. The words beside each say what it does.
function coachSwitches(settings) {
  const toggle = (key, title, note) => {
    const label = el('label', 'toggle');
    const box = el('input'); box.type = 'checkbox'; box.checked = Boolean(app.data.profile.settings[key]);
    box.addEventListener('change', () => { app.data.profile.settings[key] = box.checked; app.store.save('profile'); applyLook(); if (!box.checked && key === 'feedback') $('verdict').replaceChildren(); });
    const text = el('span'); text.append(el('strong', '', title), el('span', 'tiny', ` ${note}`));
    label.append(box, text);
    settings.append(label);
  };
  if (app.data.profile.settings.sound === undefined) app.data.profile.settings.sound = true;
  if (app.data.profile.settings.questions === undefined) app.data.profile.settings.questions = true;
  toggle('questions', T('Ask me questions.'), T('At key moments the coach asks you to tap what their move changed, to find what is wrong with a risky move, and to say why a puzzle answer works. He asks less as you get them right.'));
  toggle('guard', T('Stop me before a blunder.'), T('The coach pauses before a move that gives something away and has you find the problem yourself. Blunders still count in your numbers.'));
  toggle('feedback', T('Grade each move.'), T('Shows Best, Good, Inaccuracy, Mistake or Blunder after every move, with a Why button.'));
  if (app.data.profile.settings.premove === undefined) app.data.profile.settings.premove = true;
  toggle('premove', T('Premoves.'), T('In free play and drills you can choose your next move while the opponent is thinking; it is played the moment they move. Not in training games, where looking at their move first is the exercise.'));
  if (app.data.profile.settings.clock === undefined) app.data.profile.settings.clock = true;
  toggle('clock', T('Clock in training games.'), T('From stage 3 the coach\'s games are timed: 15 minutes each, then 10. The clock stops while he is talking to you. Free play has its own clock choice.'));
  if (app.data.profile.settings.dots === undefined) app.data.profile.settings.dots = true;
  toggle('dots', T('Show legal moves.'), T('Dots on the squares the piece you picked up can go to.'));
  toggle('autoQueen', T('Always promote to a queen.'), T('A pawn that reaches the last row becomes a queen at once, without asking.'));
}

function pingKeyRow(settings) {
  const keyRow = el('div', 'row');
  const keyName = (k) => (k === ' ' ? T('Space') : k.length === 1 ? k.toUpperCase() : k);
  const keyBtn = el('button', 'small', app.rebinding ? T('Press a key\u2026') : T`Ping key: ${keyName(pingKey())}`);
  keyBtn.id = 'ping-key';
  keyBtn.addEventListener('click', () => { app.rebinding = true; keyBtn.textContent = T('Press a key\u2026'); });
  keyRow.append(keyBtn, el('span', 'tiny', T('Click, then press the key you want for Ping. Esc cancels.')));
  const keyboard = !matchMedia('(pointer:coarse)').matches; // a phone has no keys to choose
  if (keyboard) settings.append(keyRow);
  if (keyboard) settings.append(el('p', 'tiny', T('Shortcuts on a keyboard: H hint, W what changed, F flip, U undo, N menu, the ping key, and the arrow keys in a replay. Middle-click a square to ping it.')));
}

// Where his progress is kept, and moving it by file (the copies that run without Claude).
function storageNotes(settings) {
  if (STANDALONE) {
    settings.append(el('p', 'tiny', app.store.account ? T('Progress is saved to your account, so it follows you to any device you sign in on. A copy stays on this device for when you have no internet.')
      : cloudConfigured() ? T('Progress is saved on this device only. Sign in to keep it safe and use it on your other devices. You can also back it up to a file.')
        : T('Progress is saved on this device only. To move it to another device, or to keep a copy in case this browser\'s data is cleared, back it up to a file.')));
    const row = el('div', 'row');
    const out = el('button', 'small', T('Back up progress'));
    out.addEventListener('click', backupProgress);
    const pick = el('input'); pick.type = 'file'; pick.accept = 'application/json,.json'; pick.hidden = true;
    pick.addEventListener('change', () => { if (pick.files[0]) restoreProgress(pick.files[0]); pick.value = ''; });
    const back = el('button', 'small', T('Restore from a backup'));
    back.addEventListener('click', () => pick.click());
    row.append(out, back, pick);
    settings.append(row);
    const state = window.__offline;
    settings.append(el('p', 'tiny', state === 'ready' ? T('Saved for offline use: this copy opens with no internet on this device.')
      : state === 'pending' ? T('Still saving itself for offline use. Keep it open for a moment while you are online.')
        : T('This browser did not let the trainer save itself for offline use, so it needs internet to open.')));
    settings.append(el('p', 'tiny', T('On an iPhone: open this page in Safari, tap Share, then Add to Home Screen. Open it once from the Home Screen while online before relying on it offline. The AI coach is not part of this copy.')));
  } else {
    settings.append(el('p', 'tiny', app.store.mode === 'account'
      ? T('Progress is saved to your Claude account, so it follows you to any device you sign in on. Only you can open this site unless you share it, and anyone you share it with gets their own separate progress.')
      : T('Progress is saved in this browser only. Open the site while signed in to Claude to keep it across devices.')));
  }
}

export function coachSettingsCard() {
  const settings = el('div', 'card');
  settings.append(el('h3', '', T('Coach settings')));
  coachSwitches(settings);
  pingKeyRow(settings);
  storageNotes(settings);
  return settings;
}

export function accountCard() {
  // The public website: the account has its place on this page too (on phones its button is not shown beside the board).
  const acct = el('div', 'card');
  const signed = Boolean(app.store.account);
  acct.append(el('h3', '', T('Account')), el('p', '', signed ? T('You are signed in. Your progress follows you to any device you sign in on.') : T('Sign in to keep your progress safe and to use it on your other devices. Everything works without an account too.')));
  const arow = el('div', 'row');
  const abtn = el('button', signed ? '' : 'accent', signed ? T('Manage my account') : T('Sign in'));
  abtn.id = 'account-open';
  abtn.addEventListener('click', () => accountPanel());
  arow.append(abtn); acct.append(arow);
  return acct;
}

// Something is wrong or could be better: a new issue on the site's GitHub page with the technical details filled in.
// He reads it there and sends it himself. A copy without such a page copies the same details instead.
export function problemCard() {
  const card = el('div', 'card'); card.id = 'problem-card';
  const repo = (window.SITE_CONFIG && window.SITE_CONFIG.repo) || ''; const online = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo);
  card.append(el('h3', '', pastErrors().length ? T('Something went wrong earlier') : T('Report a problem')));
  card.append(el('p', '', online ? T('Opens a form on GitHub with the technical details filled in. You see it all before you send it, and it is public. You need a free GitHub account. It holds no games and no personal progress.')
    : T('Copy the report and send it to whoever looks after this trainer. It holds no games and no personal progress.')));
  const row = el('div', 'row');
  const text = () => `${T('What happened, and what did you expect?')}\n\n\n${T('Technical details')}:\n\n\`\`\`json\n${problemReport().slice(0, 3500)}\n\`\`\`\n`;
  if (online) {
    const a = el('button', 'accent', T('Report a problem')); a.id = 'problem-link';
    a.addEventListener('click', () => window.open(`${repo}/issues/new?title=${encodeURIComponent(T('Problem: '))}&body=${encodeURIComponent(text())}`, '_blank', 'noopener'));
    row.append(a);
  }
  const b = el('button', online ? '' : 'accent', T('Copy the problem report')); b.id = 'problem-copy';
  b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(text()); b.textContent = T('Copied'); } catch { const t = el('textarea', 'save-code', text()); t.readOnly = true; b.replaceWith(t); t.select(); } });
  row.append(b); card.append(row);
  return card;
}

export function aboutLine() {
  return el('p', 'tiny', T`Built on open-source software ${STANDALONE ? T('bundled with this copy') : T('loaded from public CDNs')}: the chessground board (GPL-3.0), the Stockfish engine (GPL-3.0) and chess.js rules (BSD-2-Clause). Piece images by Colin M.L. Burnett. Most puzzles and all opening names come from the Lichess open database, which is in the public domain. The sounds are made in the page.`);
}

export function legalLinks() {
  // The public website: where its privacy notice and its licences are.
  const links = el('p', 'tiny');
  const a1 = el('a', '', T('Privacy')); a1.href = 'privacy.html';
  const a2 = el('a', '', T('Licences and source')); a2.href = 'licences.html';
  links.append(a1, ' \u00b7 ', a2);
  return links;
}
