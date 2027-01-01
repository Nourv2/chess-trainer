// How the trainer looks: theme, board, pieces, speed.

import { LANGS, READY, lang, setLang, t as T } from '../../i18n.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { el } from '../core/util.js';
import { renderPlan } from './plan.js';

export const PAGES = ['home', 'learn', 'games', 'progress', 'settings'];
const BOARDS = { forest: ['#f0ebda', '#57906a'], walnut: ['#f0d9b5', '#b58863'], ocean: ['#e4ecf4', '#5f88b4'], slate: ['#e7e9ee', '#7d8798'], rose: ['#f5e9e4', '#b9777c'], night: ['#a9b4c8', '#56657f'] };
const hostTheme = document.documentElement.dataset.theme || null; // what the page was opened with

export const icon = (paths) => { const t = document.createElement('template'); t.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`; return t.content.firstChild; };

// The look the learner chose: light or dark (or whatever the device says), and the colours of the board.
export function applyLook() {
  const s = app.data.profile.settings; const root = document.documentElement;
  if (s.theme === 'light' || s.theme === 'dark') root.dataset.theme = s.theme;
  else if (hostTheme) root.dataset.theme = hostTheme; else delete root.dataset.theme;
  if (BOARDS[s.board] && s.board !== 'forest') root.dataset.board = s.board; else delete root.dataset.board;
  if (s.pieces === 'symbols' || s.pieces === 'letters') root.dataset.pieces = s.pieces; else delete root.dataset.pieces;
  // The phone's own status bar takes the colour of the page.
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = getComputedStyle(root).getPropertyValue('--paper').trim() || bar.content;
  if (app.board) app.board.set({ animation: { enabled: s.motion !== 'off', duration: { fast: 110, slow: 380 }[s.motion] || 200 }, movable: { showDests: s.dots !== false }, premovable: { showDests: s.dots !== false } });
}

// Settings: how the site looks.
export function lookCard() {
  const card = el('div', 'card');
  card.append(el('h3', '', T('Appearance')));
  const s = app.data.profile.settings;
  if (READY.length > 1) {
    const row = el('label', 'lang-row', T('Language'));
    const pick = el('select'); pick.id = 'pick-lang';
    for (const code of READY) { const o = el('option', '', LANGS[code]); o.value = code; o.lang = code; pick.append(o); }
    pick.value = lang;
    pick.addEventListener('change', async () => { const to = pick.value; app.store.save('profile'); // a slow connection must not hold the choice back
      try { if (app.store.flush) await Promise.race([app.store.flush(), new Promise((r) => setTimeout(r, 2500))]); } catch { /* kept on this device, sent later */ }
      setLang(to); });
    row.append(' ', pick); card.append(row);
  }
  const theme = el('div', 'seg3'); theme.setAttribute('role', 'group'); theme.setAttribute('aria-label', T('Light or dark'));
  for (const [key, label] of [['system', T('As my device')], ['light', T('Light')], ['dark', T('Dark')]]) {
    const b = el('button', '', label);
    b.setAttribute('aria-pressed', String((s.theme || 'system') === key));
    b.addEventListener('click', () => { s.theme = key; app.store.save('profile'); applyLook(); renderPlan(); });
    theme.append(b);
  }
  const boards = el('div', 'swatches'); boards.setAttribute('role', 'group'); boards.setAttribute('aria-label', T('Board colours'));
  for (const [key, [light, dark]] of Object.entries(BOARDS)) {
    const b = el('button', 'swatch');
    b.style.setProperty('--l', light); b.style.setProperty('--d', dark);
    b.title = { forest: T('Forest'), walnut: T('Walnut'), ocean: T('Ocean'), slate: T('Slate'), rose: T('Rose'), night: T('Night') }[key] || key; b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', String((s.board || 'forest') === key));
    b.addEventListener('click', () => { s.board = key; app.store.save('profile'); applyLook(); renderPlan(); });
    boards.append(b);
  }
  const pieces = el('div', 'seg3'); pieces.setAttribute('role', 'group'); pieces.setAttribute('aria-label', T('Pieces'));
  for (const [key, label] of [['classic', T('Classic')], ['symbols', T('Symbols')], ['letters', T('Letters')]]) {
    const b = el('button', '', label);
    b.dataset.pieces = key;
    b.setAttribute('aria-pressed', String((s.pieces || 'classic') === key));
    b.addEventListener('click', () => { s.pieces = key; app.store.save('profile'); applyLook(); renderPlan(); });
    pieces.append(b);
  }
  const motion = el('div', 'seg3 seg4'); motion.setAttribute('role', 'group'); motion.setAttribute('aria-label', T('How fast the pieces move'));
  for (const [key, label] of [['off', T('No animation')], ['fast', T('Fast')], ['normal', T('Normal')], ['slow', T('Slow')]]) {
    const b = el('button', '', label);
    b.dataset.motion = key;
    b.setAttribute('aria-pressed', String((s.motion || 'normal') === key));
    b.addEventListener('click', () => { s.motion = key; app.store.save('profile'); applyLook(); renderPlan(); });
    motion.append(b);
  }
  card.append(el('p', 'tiny', T('Light or dark')), theme, el('p', 'tiny', T('Board colours')), boards, el('p', 'tiny', T('Pieces')), pieces, el('p', 'tiny', T('How fast the pieces move')), motion);
  const volume = el('div', 'seg3 seg4'); volume.setAttribute('role', 'group'); volume.setAttribute('aria-label', T('Sound'));
  for (const [key, label] of [['off', T('Off')], ['quiet', T('Quiet')], ['normal', T('Normal')], ['loud', T('Loud')]]) {
    const b = el('button', '', label);
    b.dataset.volume = key;
    b.setAttribute('aria-pressed', String((s.sound === false ? 'off' : s.volume || 'normal') === key));
    b.addEventListener('click', () => { s.sound = key !== 'off'; if (key !== 'off') s.volume = key; app.store.save('profile'); renderPlan(); sound('capture'); });
    volume.append(b);
  }
  card.append(el('p', 'tiny', T('Sound')), volume);
  return card;
}
