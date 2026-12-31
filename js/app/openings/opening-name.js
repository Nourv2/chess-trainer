// The name of the opening on the board, and what the coach can say about it.

import { t as T } from '../../i18n.js';
import * as Openings from '../../openings.js';
import { askCoach } from '../coach/ai.js';
import { say } from '../coach/log.js';
import { app } from '../core/state.js';
import { $ } from '../core/util.js';

export function showOpening(entry) {
  app.openingNow = entry || null;
  const chip = $('opening-chip');
  chip.hidden = !app.openingNow;
  if (app.openingNow) chip.textContent = app.openingNow.name.length > 34 ? `${app.openingNow.name.slice(0, 33)}\u2026` : app.openingNow.name;
  $('stage-chip').hidden = Boolean(app.openingNow);
}

// What the coach says about a named opening: its moves, the idea, and whether it suits a beginner.
// The box for typed questions. On a phone it is folded behind the "Ask" chip to leave room for the answers.
export function openAsk(open) {
  document.querySelector('.coach').classList.toggle('ask-open', open);
  $('ask-toggle').setAttribute('aria-expanded', String(open));
}

export function explainOpening(entry = app.openingNow, related = []) {
  if (!entry) return;
  const info = Openings.about(entry.name);
  say({
    title: T`Opening: ${entry.name}`, explain: true,
    lines: [T`The moves: ${Openings.numbered(entry.moves)}.`, info.idea || T('I have no notes on this one beyond its name.'), info.forYou ? T`For you: ${info.forYou}` : '', related.length ? T`Related names: ${related.join('; ')}.` : ''],
    aside: true, actions: app.ai ? [{ label: T('Tell me more'), fn: (b) => { b.disabled = true; askCoach(T`Tell me about the ${entry.name}: where the name comes from, who plays it, and the main idea.`, { intent: 'opening' }); } }] : [],
  });
}

// Keeps track of the opening during a game, and mentions it once when the game leaves the named lines.
export function noteOpening(g) {
  if (g.drill) { showOpening(null); return; }
  const ply = g.chess.history().length;
  if (ply <= 30 && !g.openingDone) {
    const hit = Openings.nameOfGame(g.startFen, g.chess.history());
    if (hit) g.opening = hit;
    const leftBook = g.opening && !Openings.lookup(g.chess.fen());
    if (g.opening && !g.openingTold && !g.free && ((leftBook && ply >= 4) || ply >= 12)) {
      g.openingTold = true;
      const info = Openings.about(g.opening.name);
      say({ title: T`Opening: ${g.opening.name}`, lines: [info.idea, info.forYou ? T`For you: ${info.forYou}` : ''], aside: true, actions: [{ label: T('More about it'), fn: (b) => { b.disabled = true; explainOpening(g.opening); } }] });
    }
    if (ply >= 30 || (leftBook && ply - g.opening.ply >= 6)) g.openingDone = true;
  }
  showOpening(g.opening || null);
}
