// The board: what may be moved now, handing a move to the running activity, promotion, the strips above and below.

import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import { endTell, renderMoves, shownPos, tryMove } from './demo.js';
import { setShapes } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, side } from '../core/util.js';
import { onGameMove } from '../game/loop.js';
import { onReviewMove } from '../learn/review.js';
import { onOpeningMove } from '../openings/learn.js';

export function position() {
  if (app.mode === 'replay' && app.replay) return { chess: app.replay.chess, you: app.replay.human, canMove: false };
  if (app.mode === 'review' && app.opening) return { chess: app.opening.chess, you: app.opening.op.side, canMove: app.opening.phase === 'play' && !app.opening.busy && app.opening.chess.turn() === app.opening.op.side };
  if (app.mode === 'review' && app.review) return { chess: app.review.chess, you: app.review.you, canMove: !app.review.done };
  if (app.game) {
    const theirs = Boolean(app.game.rival && app.game.rival.kind === 'local' && app.game.rival.take && !app.game.over); // the other player, on this board
    return { chess: app.game.chess, you: app.game.human, canMove: theirs || (!app.game.over && !app.game.busy && app.game.chess.turn() === app.game.human), mover: theirs ? app.game.chess.turn() : app.game.human };
  }
  return { chess: new Chess(), you: 'w', canMove: false };
}

export function destsOf(chess) {
  const map = new Map();
  for (const m of chess.moves({ verbose: true })) {
    if (!map.has(m.from)) map.set(m.from, []);
    map.get(m.from).push(m.to);
  }
  return map;
}

// A premove is a move chosen while the opponent is still thinking. Allowed in free play and drills;
// not in the coach's training games, where looking at their move first is the whole exercise.
export const premoveOn = (g) => Boolean(g && !g.over && !g.rival && app.mode === 'game' && (g.free || g.drill) && app.data && app.data.profile.settings.premove !== false); let peekStatus = null; let peekText = ''; let peekLen = 0;
export function peek(to) {
  if (app.mode !== 'game' || !app.game || app.demo || app.asking) return;
  const hist = app.game.chess.history({ verbose: true });
  const n = hist.length;
  if (!n) return;
  const at = Math.max(0, Math.min(n, to));
  if (at >= n) { if (app.peekAt != null) { endPeek(); syncBoard(); renderMoves(); } return; }
  if (app.peekAt == null) peekStatus = $('status').textContent;
  app.peekAt = at; peekLen = n;
  const m = at ? hist[at - 1] : null;
  const c = new Chess(m ? m.after : hist[0].before);
  app.board.set({ fen: c.fen(), turnColor: side(c.turn()), check: c.isCheck(), lastMove: m ? [m.from, m.to] : undefined, movable: { color: undefined, dests: new Map() }, premovable: { enabled: false } });
  setShapes([], []);
  renderMoves();
  peekText = T`Looking back: move ${at} of ${n}`;
  setStatus(peekText);
}
export function endPeek() {
  app.peekAt = null;
  if ($('status').textContent === peekText && peekStatus != null) setStatus(peekStatus);
  peekStatus = null;
}

export function syncBoard() {
  if (app.dropPromo) app.dropPromo();
  if (app.demo) endTell(true); // the real position takes over from whatever was being shown
  if (app.peekAt != null) {
    // Still looking back at the same game: the earlier position stays, only the board's side can change.
    if (app.mode === 'game' && app.game && app.game.chess.history().length === peekLen) { app.board.set({ orientation: app.orientation }); return; }
    endPeek();
    renderMoves();
  }
  const { chess, you, canMove, mover } = position();
  const hist = chess.history({ verbose: true });
  const last = hist[hist.length - 1];
  const waiting = app.mode === 'game' && premoveOn(app.game) && app.game.thinking && chess.turn() !== you; // their move: a premove may be set
  app.board.set({
    fen: chess.fen(),
    orientation: app.orientation,
    turnColor: side(chess.turn()),
    check: chess.isCheck(),
    lastMove: last ? [last.from, last.to] : undefined,
    movable: { color: canMove || waiting ? side(mover || you) : undefined, dests: canMove ? destsOf(chess) : new Map() },
    premovable: { enabled: waiting || (canMove && premoveOn(app.game)) },
  });
  if (!canMove && !waiting) app.board.cancelPremove();
  document.body.classList.toggle('settled', app.mode === 'review' && !app.opening && Boolean(app.review) && Boolean(app.review.done) && !app.review.asked);
  document.body.classList.remove('resulted');
  document.body.classList.toggle('nogame', app.mode === 'game' && !app.game);
  $('btn-new').classList.toggle('accent', !(app.game && !app.game.over));
  renderStrips();
}
function askPromotion() {
  return new Promise((resolve) => {
    const box = $('promo');
    box.hidden = false;
    const done = (v) => { app.dropPromo = null; box.hidden = true; box.removeEventListener('click', onClick); resolve(v); };
    const onClick = (e) => { const b = e.target.closest('[data-p]'); if (b) done(b.dataset.p); };
    if (app.dropPromo) app.dropPromo();
    app.dropPromo = () => done(null);
    box.addEventListener('click', onClick);
  });
}

export async function onBoardMove(orig, dest) {
  const shown = app.demo;
  const { chess } = shownPos();
  const piece = chess.get(orig);
  let promotion;
  if (piece && piece.type === 'p' && (dest[1] === '8' || dest[1] === '1')) promotion = app.data.profile.settings.autoQueen ? 'q' : await askPromotion();
  if (promotion === null) { syncBoard(); return; }
  const mv = { from: orig, to: dest, promotion };
  if (shown) { if (app.demo === shown) tryMove(mv); return; }
  if (app.mode === 'review' && app.opening) onOpeningMove(mv); else if (app.mode === 'review') onReviewMove(mv); else onGameMove(mv);
}

const PIECE_GLYPH = { p: '\u265F', n: '\u265E', b: '\u265D', r: '\u265C', q: '\u265B' };
function renderStrips() {
  const { chess, you } = position();
  const count = { w: {}, b: {} };
  for (const row of chess.board()) for (const c of row) if (c) count[c.color][c.type] = (count[c.color][c.type] || 0) + 1;
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const VALS = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const lost = (color) => Object.keys(start).map((t) => PIECE_GLYPH[t].repeat(Math.max(0, start[t] - (count[color][t] || 0)))).join('');
  const total = (color) => Object.keys(start).reduce((a, t) => a + VALS[t] * (count[color][t] || 0), 0);
  const low = app.orientation === 'white' ? 'w' : 'b'; const high = low === 'w' ? 'b' : 'w'; // who sits at the bottom, also after a flip
  const lead = total(low) - total(high);
  $('top-side').className = `side ${high}`;
  $('bottom-side').className = `side ${low}`;
  $('bottom-caps').textContent = lost(high) + (lead > 0 ? ` +${lead}` : '');
  $('top-caps').textContent = lost(low) + (lead < 0 ? ` +${-lead}` : '');
  const mineUp = Boolean(app.game || app.review || app.opening || app.replay) && you !== low; const [name, me] = [$('top-name'), $('my-name')];
  if ((name.parentElement.id === 'bottom-strip') !== mineUp) { $(mineUp ? 'bottom-side' : 'top-side').after(name); $(mineUp ? 'top-side' : 'bottom-side').after(me); }
}

export function setStatus(text, tone = '') { const s = $('status'); s.textContent = text; s.className = `status ${tone}`; }
