// Pointing at a square or drawing a move to ask what the coach thinks of it.

import { classifyDrop, scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { t as T } from '../../i18n.js';
import { shownPos } from './demo.js';
import { say, setShapes, youSay } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, FILES } from '../core/util.js';

export function setPing(on) {
  $('ping-layer').hidden = !on;
  $('btn-ping').setAttribute('aria-pressed', String(on));
}

export function squareAt(e) {
  const r = $('board').getBoundingClientRect();
  const fx = Math.floor((e.clientX - r.left) / (r.width / 8));
  const ry = Math.floor((e.clientY - r.top) / (r.height / 8));
  if (fx < 0 || fx > 7 || ry < 0 || ry > 7) return null;
  return app.orientation === 'white' ? FILES[fx] + (8 - ry) : FILES[7 - fx] + (ry + 1);
}

export function ping(a, b) {
  if (app.mode === 'game' && app.game && app.game.rival && !app.game.over) return; // no help against another person
  const { chess, you } = shownPos();
  const fen = chess.fen();
  app.pinged.push({ a, b: b && b !== a ? b : null });
  if (app.pinged.length > 4) app.pinged.shift();
  if (!b || a === b) {
    const p = Coach.pingSquare(fen, a, you);
    youSay(T`Ping: ${a}`);
    say({ title: p.title, lines: p.lines });
    setShapes(undefined, p.shapes);
    return;
  }
  const p = Coach.pingMove(fen, a, b, you);
  youSay(T`Ping: ${a} to ${b}`);
  if (!p.legal) { say({ title: p.title, lines: p.lines }); if (p.shapes.length) setShapes(undefined, p.shapes); return; }
  setShapes(undefined, [{ orig: a, dest: b, brush: 'blue' }]);
  const verdict = async (btn) => {
    if (btn) btn.disabled = true;
    say({ tone: p.safe ? 'good' : 'bad', title: `${p.title}: ${p.safe ? T('passes the safety check') : T('fails the safety check')}`, lines: p.lines });
    setShapes(undefined, p.shapes);
    try {
      const best = (await app.engine.search(fen, { movetime: 300 })).lines[0];
      const mine = (await app.engine.search(fen, { movetime: 250, searchmoves: [p.facts.uci] })).lines[0];
      if (!best || !mine) return;
      const drop = Math.max(0, winPct(scoreToCp(best.score)) - winPct(scoreToCp(mine.score)));
      const cls = best.uci === p.facts.uci ? 'best' : classifyDrop(drop);
      const text = cls === 'best' ? T('Looking deeper, this is the strongest move here.')
        : cls === 'good' ? T('Looking deeper, it is a fine move.')
          : cls === 'inaccuracy' ? T('Looking deeper, it is playable but there is something better.')
            : T`Looking deeper, it loses ground: about ${Math.round(drop)} points of winning chances.`;
      say({ tone: cls === 'mistake' || cls === 'blunder' ? 'bad' : 'info', lines: [text] });
    } catch { /* the static verdict above still stands */ }
  };
  // In free play the answer comes straight away; elsewhere he is asked to look first.
  if (app.mode === 'game' && app.game && app.game.free && !app.demo) { verdict(null); return; }
  say({ title: T`Is ${p.title} safe?`, lines: [p.question], aside: true, actions: [{ label: T('Show verdict'), primary: true, fn: verdict }] });
}
