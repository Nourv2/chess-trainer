// Moving progress to another device: as text or as a file.

import { t as T } from '../../i18n.js';
import * as Save from '../../save.js';
import { say } from '../coach/log.js';
import { app } from '../core/state.js';
import { LOCALE, el } from '../core/util.js';
import { showView } from '../router.js';

const saveFacts = (s) => [T`Games: ${s.games.list.length}`, T`Mistakes to repeat: ${s.deck.cards.length}`, s.games.list.length ? T`Last game: ${new Date(Save.latest(s.games)).toLocaleDateString(LOCALE)}` : ''].filter(Boolean).join(' \u00b7 ');

let saveInUse = null; // { card, lang, busy() }: the page can be drawn again while he is copying or pasting
export function saveCard() {
  if (saveInUse && location.hash === '#settings' && saveInUse.lang === document.documentElement.lang && saveInUse.busy()) return saveInUse.card;
  const card = el('div', 'card save-card');
  card.id = 'save-card';
  card.append(el('h3', '', T('Your save')), el('p', '', T('Copy your whole progress as text and paste it into another Chess Trainer. No internet and no account needed.')));
  const note = el('p', 'save-note'); note.setAttribute('role', 'status'); note.hidden = true;
  const tell = (text, tone = '') => { note.hidden = !text; note.textContent = text; note.dataset.tone = tone; };

  const code = el('textarea', 'save-code'); code.id = 'save-code'; code.readOnly = true; code.hidden = true; code.rows = 3; code.dir = 'ltr';
  code.setAttribute('aria-label', T('Your save as text'));
  code.addEventListener('focus', () => code.select());
  const copy = el('button', 'accent', T('Copy my save')); copy.id = 'save-copy';
  let ready = false; // the text is made already, so this tap can copy it at once (browsers want that)
  copy.addEventListener('click', async () => {
    if (!ready) {
      copy.disabled = true;
      try { code.value = await Save.pack(await Save.collect(app.store)); } catch { code.value = ''; }
      copy.disabled = false;
      if (!code.value) { tell(T('The save could not be made. Try again.'), 'bad'); return; }
    }
    code.hidden = false;
    let ok = false;
    try { await navigator.clipboard.writeText(code.value); ok = true; } catch {
      code.focus(); code.select(); code.setSelectionRange(0, code.value.length);
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    if (ok) { ready = false; copy.textContent = T('Copy my save'); tell(T('Copied. Paste it into the other trainer, or into a note to keep it.'), 'good'); } else if (!ready) { ready = true; copy.textContent = T('Copy it now'); tell(T('Your save is ready. Tap the button once more to copy it.')); } else tell(T('This browser does not let me copy. Hold your finger on the text, choose Select All, then Copy.'));
  });

  const paste = el('textarea', 'save-code'); paste.id = 'save-paste'; paste.rows = 2; paste.dir = 'auto'; paste.placeholder = T('Paste a save here');
  paste.setAttribute('aria-label', T('Paste a save here')); paste.spellcheck = false; paste.autocapitalize = 'off'; paste.setAttribute('autocorrect', 'off');
  const found = el('div', 'save-found'); found.id = 'save-found'; found.hidden = true;
  const swap = async (save) => {
    tell(T('Loading the save\u2026'));
    for (const b of card.querySelectorAll('button')) b.disabled = true;
    const ok = await app.store.replaceAll(save).catch(() => false);
    if (!ok) { for (const b of card.querySelectorAll('button')) b.disabled = false; tell(T('The save could not be stored, so nothing was changed. Check your connection or free some space, then try again.'), 'bad'); return; }
    try { sessionStorage.setItem('chess-trainer-restored', 'save'); } catch { /* no session storage */ }
    // Start again from the new save at once, before anything in memory is saved over it.
    location.reload();
  };
  let turn = 0;
  paste.addEventListener('input', async () => {
    const mine = ++turn;
    found.hidden = true; found.replaceChildren(); tell('');
    const { save, error } = await Save.unpack(paste.value);
    if (mine !== turn || error === 'empty') return;
    if (error) {
      tell({ cut: T('A part of the save is missing. Copy it again and paste all of it.'), newer: T('This save comes from a newer Chess Trainer. Update this one first.'), 'old browser': T('This browser is too old to read a save. Update it, or use another one.') }[error] || T('That is not a Chess Trainer save. Nothing was changed.'), 'bad');
      return;
    }
    const lines = [[T('The save you pasted'), saveFacts(save)], [T('This trainer now'), saveFacts(app.data)]];
    for (const [name, facts] of lines) { const p = el('p'); p.append(el('strong', '', name), el('br'), facts); found.append(p); }
    if (save.made && Save.latest(app.data.games) > save.made) found.append(el('p', 'save-warn', T('Careful: you played here after that save was made. Those games are not in it.')));
    found.append(el('p', 'tiny', T('The pasted save takes the place of this one. You can go back afterwards.')));
    const row = el('div', 'row');
    const yes = el('button', 'accent', T('Use this save')); yes.id = 'save-use'; yes.addEventListener('click', () => swap(save));
    const no = el('button', '', T('Cancel')); no.addEventListener('click', () => { paste.value = ''; found.hidden = true; found.replaceChildren(); });
    row.append(yes, no); found.append(row); found.hidden = false;
  });

  const row = el('div', 'row'); row.append(copy);
  const undo = el('button', 'small', T('Go back to the save I had before')); undo.id = 'save-undo'; undo.hidden = true;
  const shown = location.hash === '#settings'; // the card is built with every page, so look things up only when it is on screen
  if (shown) app.store.before().then((old) => { if (!old) return; undo.hidden = false; undo.title = saveFacts(old); undo.addEventListener('click', () => swap(old)); }).catch(() => {});
  card.append(row, code, paste, note, found, undo);
  saveInUse = { card, lang: document.documentElement.lang, busy: () => Boolean(paste.value || !code.hidden || !note.hidden) };
  try {
    if (shown && sessionStorage.getItem('chess-trainer-restored') === 'save') { sessionStorage.removeItem('chess-trainer-restored'); tell(T('Done. This trainer now has that save.'), 'good'); setTimeout(() => card.scrollIntoView({ block: 'center' }), 600); }
  } catch { /* no session storage */ }
  return card;
}

export async function backupProgress() {
  const name = `chess-trainer-progress-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([app.store.exportAll()], name, { type: 'application/json' });
  try {
    // On a phone the share sheet is the way to save a file; elsewhere it is an ordinary download.
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
      await navigator.share({ files: [file], title: T('Chess Trainer progress') });
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return; // the share sheet was closed
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export async function restoreProgress(file) {
  let ok = false;
  try { ok = await app.store.importAll(await file.text()); } catch { ok = false; }
  location.hash = 'play';
  showView('board');
  if (!ok) { say({ tone: 'bad', lines: [T('That file is not a Chess Trainer backup, so nothing was changed.')] }); return; }
  // Start again from the restored data at once, before anything in memory is saved over it.
  try { sessionStorage.setItem('chess-trainer-restored', '1'); } catch { /* no session storage */ }
  location.reload();
}
