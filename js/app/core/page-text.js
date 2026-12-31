// Puts the words written in index.html into the page's language. Imported first, for its effect.

import { lang, rtl, t as T } from '../../i18n.js';
import { STANDALONE_COPY } from './util.js';

// The words that are written in index.html itself, put into the page's language before anything else happens.
if (lang !== 'en') {
  document.documentElement.lang = lang;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  if (lang === 'ar' && !STANDALONE_COPY) { const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;700&display=swap'; document.head.append(f); }
  document.title = T('Chess Trainer');
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    const text = n.nodeValue.trim().replace(/\s+/g, ' ');
    if (/[A-Za-z]{2}/.test(text) && !n.parentElement.closest('script,style')) n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, () => T(text));
  }
  for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) { const v = e.getAttribute(a); if (v && /[A-Za-z]{2}/.test(v)) e.setAttribute(a, T(v)); }
}
