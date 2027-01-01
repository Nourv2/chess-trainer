// How the trainer teaches, in plain words, and why. The studies behind it are in LEARNING.md on the site's GitHub page.

import { t as T } from '../../i18n.js';
import { el } from '../core/util.js';
import { fold } from '../learn/checkup.js';

export function methodCard() {
  const card = el('div', 'card'); card.id = 'method-card';
  const ul = el('ul', 'report-list');
  const point = (head, text) => { const li = el('li'); li.append(el('b', '', head), el('span', '', text)); ul.append(li); };
  point(T('You try first, then I explain'), T('A wrong first try is useful: it shows you what the explanation is for.'));
  point(T('You find it, you do not reread it'), T('Pulling something out of your head makes it stay. Reading it again only feels like learning.'));
  point(T('It comes back just before you forget it'), T('Days apart, each time a little later. What you miss comes back in the same session and again tomorrow.'));
  point(T('Ideas are mixed, and sometimes there is nothing'), T('In a game nobody says which idea it is, or that there is one. So I often do not say either.'));
  point(T('I show the reason, not only the move'), T('The reason is what carries over to a position you have never seen.'));
  point(T('I help less as you get better'), T('Help that stays too long gets in the way.'));
  point(T('You play less than you think you should'), T('Lessons and going over your own games move a rating more per hour than playing one game after another. Play, then look at it with me.'));
  card.append(fold(T('How you learn here, and why it feels hard'), el('p', '', T('If it feels harder than watching videos, that is the point. People who learn this way think they learn less, and then do better.')), ul));
  const repo = (window.SITE_CONFIG && window.SITE_CONFIG.repo) || '';
  if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo)) { const a = el('a', '', T('The studies behind this')); a.href = `${repo}/blob/main/LEARNING.md`; a.target = '_blank'; a.rel = 'noopener'; const p = el('p', 'tiny'); p.append(a); ul.after(p); }
  return card;
}
