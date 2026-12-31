// Small helpers used everywhere: finding and making elements, waiting, reading engine scores.

import { lang } from '../../i18n.js';

export const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const mateFor = (score) => (score.mate > 0 && score.mate <= 4 ? score.mate : 0);          // a mate short enough to teach
export const mateAgainst = (score) => (score.mate < 0 && score.mate >= -3 ? -score.mate : null);
export const side = (c) => (c === 'w' ? 'white' : 'black');
export const FILES = 'abcdefgh';
export const LOCALE = lang === 'en' ? undefined : `${lang}-u-nu-latn`; // dates in the page's language, with the digits used everywhere else

export const STANDALONE_COPY = document.documentElement.dataset.standalone === 'true';
export const STANDALONE = document.documentElement.dataset.standalone === 'true'; // the copy that runs without Claude
