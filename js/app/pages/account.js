// Accounts on the public website.

import { configured as cloudConfigured, openCloud } from '../../cloud.js';
import { t as T } from '../../i18n.js';
import * as Plan from '../../plan.js';
import { say } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, LOCALE, STANDALONE, el } from '../core/util.js';
import { openImport } from '../game/import.js';
import { startReview } from '../learn/review.js';
import { showView } from '../router.js';

export const ACCOUNT_HINT = 'chess-trainer-account'; // kept while signed in, so the next visit loads the account service straight away

async function loadCloud() {
  if (!app.cloud) app.cloud = await openCloud();
  if (!app.cloud) throw new Error('offline');
  return app.cloud;
}

export const accountsOn = () => (STANDALONE || Boolean(globalThis.__cloudForTest)) && cloudConfigured();
export function refreshAccount() {
  const b = $('account-btn');
  if (!b) return;
  const on = accountsOn();
  b.hidden = !on;
  if (!on) return;
  const u = app.store && app.store.account;
  b.textContent = u ? (u.email || u.name || T('Account')) : T('Sign in');
  b.classList.toggle('in', Boolean(u));
}

// What went wrong, in words, from the account service's error code.
export function accountError(e) {
  const code = (e && e.code) || (e && e.message) || '';
  if (/popup-closed|cancelled-popup/.test(code)) return T('The Google window was closed before you signed in.');
  if (/popup-blocked/.test(code)) return T('The browser blocked the Google window. Allow pop-ups for this site, or use the email link.');
  if (/quota|too-many-requests/.test(code)) return T('Too many sign-in emails have been sent for now. Use Google, or try again later.');
  if (/invalid-email|missing-email/.test(code)) return T('That does not look like an email address.');
  if (/invalid-action-code|expired-action-code/.test(code)) return T('That link has expired or was already used. Ask for a new one.');
  if (/requires-recent-login/.test(code)) return T('For your safety, sign out, sign in again, and then delete the account.');
  if (/offline|network|timeout/.test(code)) return T('The account service could not be reached. Check your connection and try again.');
  return T('That did not work. Try again in a moment.');
}

// The account panel: signing in (Google, or a link by email), and for a signed-in visitor signing out or deleting everything.
export function accountPanel(note = '', finishing = false) {
  let m = $('account-modal');
  if (!m) {
    m = el('div', 'modal'); m.id = 'account-modal';
    m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; });
    document.body.append(m);
  }
  const sheet = el('div', 'sheet account'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
  const status = el('p', 'tiny account-status', note); status.setAttribute('role', 'status');
  const tell2 = (text) => { status.textContent = text; };
  const busy = (on) => { for (const x of sheet.querySelectorAll('button, input')) x.disabled = on; };
  const fail = (e) => { busy(false); tell2(accountError(e)); };
  const entered = () => { try { localStorage.setItem(ACCOUNT_HINT, '1'); } catch { /* loaded on request next time */ } location.reload(); };
  const button = (label, cls, fn) => { const b = el('button', cls, label); b.addEventListener('click', fn); return b; };
  const close = button(T('Close'), 'small', () => { m.hidden = true; });
  sheet.append(el('h2', '', T('Your account')));
  const u = app.store.account;
  if (u) {
    sheet.append(el('p', '', T`Signed in as ${u.email || u.name || T('your account')}.`));
    sheet.append(el('p', 'tiny', T('Your progress is saved to your account and follows you to any device you sign in on.')));
    const out = button(T('Sign out'), '', async () => {
      busy(true); tell2(T('Saving, then signing out...'));
      if (!(await app.store.flush())) { busy(false); tell2(T('Not everything has been sent to your account yet. Connect to the internet and try again, so nothing is lost.')); return; }
      try { await app.cloud.signOut(); try { localStorage.removeItem(ACCOUNT_HINT); } catch { /* gone anyway */ } app.store.forgetLocal(); location.reload(); } catch (e) { fail(e); }
    });
    let sure = false;
    const del = button(T('Delete my account and data'), 'danger', async () => {
      if (!sure) { sure = true; del.textContent = T('Yes, delete everything'); tell2(T('This removes your account and everything saved in it, for good. Press again to confirm.')); return; }
      busy(true); tell2(T('Deleting...'));
      try { await app.store.flush(); await app.cloud.deleteAccount(); try { localStorage.removeItem(ACCOUNT_HINT); } catch { /* gone anyway */ } app.store.forgetLocal(); location.reload(); } catch (e) { sure = false; del.textContent = T('Delete my account and data'); fail(e); }
    });
    const row = el('div', 'row'); row.append(out, del);
    sheet.append(row, status, close);
  } else {
    sheet.append(el('p', '', finishing ? T('One more step to finish signing in.') : T('You can use everything without an account: your progress is then kept in this browser. Sign in to keep it safe and to use it on your other devices.')));
    const email = el('input'); email.type = 'email'; email.autocomplete = 'email'; email.placeholder = T('you@example.com'); email.setAttribute('aria-label', T('Email address'));
    const pasted = el('input'); pasted.type = 'url'; pasted.placeholder = T('Paste the link from the email'); pasted.setAttribute('aria-label', T('Sign-in link'));
    const pasteRow = el('div', 'row'); pasteRow.hidden = !finishing;
    pasteRow.append(pasted, button(T('Finish signing in'), 'small', async () => {
      busy(true);
      try { const c = await loadCloud(); await c.finishLink(email.value.trim(), pasted.value.trim()); entered(); } catch (e) { fail(e); }
    }));
    if (!finishing) {
      const google = button(T('Continue with Google'), 'primary', async () => {
        busy(true); tell2(T('Opening Google...'));
        try { await (app.cloud || await loadCloud()).signInGoogle(); entered(); } catch (e) { fail(e); }
      });
      sheet.append(google);
      // Safari opens Google's window only straight after the tap, so the account service is fetched now, not then.
      if (!app.cloud) { google.disabled = true; loadCloud().catch(() => {}).finally(() => { google.disabled = false; }); }
      sheet.append(el('p', 'tiny', T('Or get a sign-in link by email. No password.')));
    }
    const send = button(T('Send me a link'), 'small', async () => {
      const to = email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { tell2(T('That does not look like an email address.')); return; }
      busy(true);
      try {
        const c = await loadCloud(); await c.sendLink(to);
        busy(false); pasteRow.hidden = false;
        tell2(T`A sign-in link is on its way to ${to}. Open it on this device. It can take a minute and may land in the spam folder. If the link opens in another browser, copy it and paste it in the box above.`);
      } catch (e) { fail(e); }
    });
    const mailRow = el('div', 'row'); mailRow.append(email, ...(finishing ? [] : [send]));
    sheet.append(mailRow, pasteRow);
    const fine = el('p', 'tiny', T('If the account already has progress, it replaces what is on this device. '));
    const privacy = el('a', '', T('Privacy')); privacy.href = 'privacy.html'; privacy.target = '_blank'; privacy.rel = 'noopener';
    fine.append(privacy);
    sheet.append(fine, status, close);
  }
  m.replaceChildren(sheet);
  m.hidden = false;
}

export function openReviewTab() {
  const due = Plan.dueCards(app.data.deck.cards);
  if (due.length) { startReview(due.slice(0, 12), 'deck'); return; }
  showView('board');
  const all = app.data.deck.cards;
  const next = all.length ? new Date(Math.min(...all.map((c) => c.due))) : null;
  say({
    title: T('Nothing due right now'),
    lines: [all.length ? T`You have ${all.length} saved position${all.length === 1 ? '' : 's'}. The next one is due ${next.toLocaleDateString(LOCALE)}.` : T('Your mistakes from games are saved here and come back as drills. Play a game first.')],
    actions: [...(all.length ? [{ label: T('Practise them anyway'), fn: () => startReview(all.slice(-8), 'practice') }] : []), { label: T('Review a game you played elsewhere'), fn: openImport }],
  });
  location.hash = 'play';
}
