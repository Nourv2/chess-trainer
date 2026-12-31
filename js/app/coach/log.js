// The coach's panel: what he says, the buttons under it, and the marks he draws on the board.

import { t as T } from '../../i18n.js';
import { refreshQuick } from './quick.js';
import { app } from '../core/state.js';
import { $, el } from '../core/util.js';

// The coach's buttons live in a bar under the conversation, not inside it: they stay in one place while
// the text scrolls and while a question is typed. The bar has two rows. The main row holds what decides
// what happens next (next position, take it back); a new main set replaces the one before. The row above
// it holds an optional extra that belongs to the latest remark (show verdict, more about it): it comes
// and goes without disturbing the main row.
function dockButtons(actions, cls, onEmpty) {
  const row = el('div', `msg-actions ${cls}`.trim());
  for (const a of actions) {
    const b = el('button', a.primary ? 'primary' : '', a.label);
    b.type = 'button';
    b.addEventListener('click', () => {
      a.fn(b, row);
      if (row.isConnected && [...row.children].every((x) => x.disabled)) onEmpty(row); // nothing left to press
    });
    row.append(b);
  }
  return row;
}
export function drawDock() {
  $('dock-acts').replaceChildren(...[app.asideRow, app.dockRow].filter(Boolean));
  $('dock').hidden = !app.dockRow && !app.asideRow;
}
function setDock(actions, box) {
  app.dockRow = actions && actions.length ? dockButtons(actions, '', (row) => clearDock(row)) : null;
  app.asideRow = null; // an extra belongs to what was said before
  if (box && app.dockRow) box.row = app.dockRow;
  drawDock();
}
function setAside(actions, box) {
  app.asideRow = actions && actions.length ? dockButtons(actions, 'aside', (row) => clearDock(row)) : null;
  if (box && app.asideRow) box.row = app.asideRow;
  drawDock();
}
export function clearDock(row) {
  if (!row) { app.dockRow = null; app.asideRow = null; } else if (row === app.dockRow) app.dockRow = null; else if (row === app.asideRow) app.asideRow = null; else return;
  drawDock();
}
export function clearLog() { $('log').replaceChildren(); clearDock(); }

export function say({ tone = 'info', title, lines = [], rule, ask, spot, actions, aside, shapes, concept, explain }) {
  const box = el('div', `msg ${tone}`);
  if (title) box.append(el('div', 'msg-title', title));
  for (const line of lines) if (line) box.append(el('p', '', line));
  if (spot) box.append(el('p', 'spot', T`Spot it next time: ${spot}`));
  if (rule) box.append(el('p', 'rule', T`Rule: ${rule}`));
  if (ask) box.append(el('p', 'rule', T`Ask yourself: ${ask}`));
  if (explain || concept) {
    app.lastExplain = { text: [title, ...lines].filter(Boolean).join(' '), concept: concept || null };
    refreshQuick();
  }
  if (actions && actions.length) (aside ? setAside : setDock)(actions, box);
  const log = $('log');
  log.append(box);
  while (log.children.length > 60) log.firstChild.remove();
  log.scrollTop = box.offsetTop - log.offsetTop; // show the new message from its first line
  if (shapes) setShapes(shapes);
  return box;
}
export const sayMsg = say;
export const TALK_HINT = T('Ask me about this game and I will play the answer out on the board.');
export const youSay = (text) => say({ tone: 'you', lines: [text] });
export const pingKey = () => (app.data && app.data.profile.settings.pingKey) || 'p';
export const lock = (row) => { if (!row) return; row.querySelectorAll('button').forEach((b) => { b.disabled = true; }); clearDock(row); };

export function setShapes(coach, ping) {
  if (coach) app.coachShapes = coach;
  if (ping) app.pingShapes = ping;
  if (!app.board || (app.data && $('view-board').hidden)) return; // off the screen the board has no size: they are drawn when it is back
  app.board.setAutoShapes([...app.coachShapes, ...app.pingShapes]);
  // When the board has turned around in the same moment, chessground draws the arrows on the picture it is throwing away and
  // then believes they are there. So look once they should be up, and draw them again if they are not.
  if (app.coachShapes.length + app.pingShapes.length) requestAnimationFrame(() => requestAnimationFrame(redrawLost));
}
function redrawLost() {
  const shapes = [...app.coachShapes, ...app.pingShapes];
  if (!shapes.some((x) => x.brush) || document.querySelector('#board .cg-shapes > g > *')) return;
  drawAgain();
}
export function drawAgain() {
  if (!app.board || $('view-board').hidden) return;
  app.board.state.dom.bounds.clear();
  app.board.state.drawable.prevSvgHash = '';
  app.board.setAutoShapes([...app.coachShapes, ...app.pingShapes]);
}
