// "Show me": understands a line written in the learner's own words and plays it on the board.

import { moveFacts } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { lang, t as T } from '../../i18n.js';
import * as Openings from '../../openings.js';
import * as Show from '../../show.js';
import { addFrames, liveGame, showFrame, shownPos, tell } from '../board/demo.js';
import { askCoach } from './ai.js';
import { say, youSay } from './log.js';
import { app } from '../core/state.js';
import { $ } from '../core/util.js';
import { onHint } from '../game/controls.js';
import { watchDrill } from '../learn/drill-demo.js';
import { revealAnswer } from '../learn/review-answer.js';
import { lessonReveal, playOut, showWhy } from '../learn/review.js';
import { openingHint } from '../openings/learn.js';
import { openAsk } from '../openings/opening-name.js';

// Asked to show something, the coach uses the board. A line of moves written in the learner's own words
// is played as he wrote it; "what happens next" plays the position on; a bare "show me" plays whatever
// the coach last talked about.
const SHOW_RE = /\b(show|demonstrate|visual\w*|replay|play (it|this|that|them) (out|again)|walk me through|let me see|see it)\b/i;
const NEXT_RE = /\b(what(?:'s| is| happens| comes| would happen| will happen)? (?:next|then|after(?:wards)?(?: that)?)|play (?:it|this|that|the puzzle|the position) out|play on|then what|and then\s*\??$|continue|keep going|carry on|go on|how does it end)\b/i;
// The same requests typed in French, Spanish and Arabic (accents removed first, see plain()).
export const plain = (q) => q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SHOW_ELSE = /\b(montre[rsz]?|fais voir|fais-moi voir|rejoue[rsz]?|muestra(?:me|lo|mela|melo)?|mostrar(?:me|lo)?|ensena(?:me|melo|mela)?|repite(?:lo|la)?)\b|أرني|ارني|اعرض|وريني/;
const NEXT_ELSE = /\b(et (?:apres|ensuite)|que se passe-t-il (?:ensuite|apres)|quelle est la suite|la suite|continue[rsz]?|y (?:despues|luego|ahora que)|que (?:pasa|viene|sigue)(?: despues| luego)?|sigue|continua)\b|ماذا بعد|ثم ماذا|ماذا يحدث بعد/;
const FILLER_ELSE = /^(montre[rsz]?|moi|fais|voir|le|la|les|ca|cela|stp|svp|plait|sil|te|s|il|vous|sur|l|echiquier|encore|coup|coach|peux|tu|me|rejouer?|reponse|solution|comment|pourquoi|et|une|fois|muestra(me|lo|melo|mela)?|mostrar(me|lo)?|puedes|ensena(me|melo|mela)?|lo|en|el|tablero|por|favor|otra|vez|jugada|respuesta|solucion|como|porque|que|de|nuevo|repite(lo|la)?|a|mi|eso|esto)$/;
const FILLER = /^(show|me|it|this|that|please|pls|the|on|a|board|visually|again|coach|can|you|could|just|play|out|answer|move|why|how|now|ok|okay|and|then|what|happens|next|to|us|solution|works|work|is|was|replay|demonstrate|see|let|line|best|right|one|more|time|step|by|i|want|mean|meant|said|visual|way|do|did|does|happened|here|there|so|yes|yeah|go)$/i;
const bareAsk = (q) => plain(q).replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).every((w) => FILLER.test(w) || (lang !== 'en' && FILLER_ELSE.test(w)));

// The line of moves a typed sentence describes, read from the position it is most likely about.
function saidLine(q) {
  if (app.mode === 'replay') return null;
  const fens = [];
  if (app.demo) fens.push(app.demo.frames[app.demo.i].fen);
  if (app.mode === 'review' && app.opening) fens.push(app.opening.chess.fen());
  else if (app.mode === 'review' && app.review) { fens.push(app.review.chess.fen()); if (app.review.card) fens.push(app.review.card.fen); }
  else if (app.game) fens.push(app.game.chess.fen());
  const p = Show.parseBest(q, [...new Set(fens)]);
  return p && Show.isLine(q, p) ? p : null;
}

// His own line, played on the board move by move, ending where it stops being possible.
async function playSaid(q, p) {
  const you = shownPos().you;
  const open = Boolean(app.mode === 'review' && app.review && app.review.done && !app.opening) || Boolean(app.mode === 'game' && app.game && app.game.over); // nothing left to spoil: the engine may join in
  const frames = Show.saidFrames(p, you, { base: p.fen });
  if (!frames.length) return;
  const threat = frames[frames.length - 1].threat;
  tell(frames, { title: T('Your line, on the board'), you, stay: !liveGame(), sandbox: open, quiet: Boolean(app.ai) });
  const s = app.demo;
  // Where his line gave one side two moves in a row, the side whose move it really is gets its best one.
  if (open && threat) {
    try {
      const best = (await app.engine.search(threat.fen, { movetime: 400 })).lines[0];
      const bf = best ? moveFacts(threat.fen, best.uci) : null;
      if (bf && app.demo === s) {
        const mine = bf.me === you;
        const why = mine ? Coach.reasons(bf)[0] : null;
        addFrames(s, [{
          fen: threat.fen, last: s.frames[s.frames.length - 1].last, tone: 'info',
          text: mine ? T`Your move there. The strongest is ${bf.san}.${why && why.text.length < 110 ? ` ${why.text}` : ''}` : T`Their move there. The strongest is ${bf.san}.`,
          shapes: [{ orig: bf.from, dest: bf.to, brush: mine ? 'green' : 'red' }, { orig: threat.uci.slice(0, 2), dest: threat.uci.slice(2, 4), brush: mine ? 'red' : 'green' }],
        }]);
      }
    } catch { /* his line alone */ }
  }
  if (app.ai) askCoach(q, { echo: false, said: { fen: p.fen, you, captions: frames.map((f) => f.text) } });
}

// What a bare "show me" plays: the thing the coach last talked about, in whatever is on the screen.
function showDefault() {
  if (app.asking) { say({ lines: [T('Answer my question first: tap the board, or press Skip.')] }); return true; }
  if (app.demo) { app.demo.playing = true; showFrame(0); return true; }
  if (app.mode === 'review' && app.opening) {
    if (app.opening.phase === 'play' && !app.opening.busy) openingHint(true);
    else say({ lines: [T('The line is being played for you now. Watch the board.')] });
    return true;
  }
  if (app.mode === 'review' && app.review) {
    if (app.review.card && app.review.card.lesson && !app.review.answer) { lessonReveal(app.review, app.review.card); return true; }
    if (!app.review.done) { revealAnswer(); return true; }
    if (app.review.answer) { showWhy(); return true; }
    return false;
  }
  if (app.mode === 'game' && app.game) {
    if (app.lastShow && app.lastShow.g === app.game && app.lastShow.ply === app.game.chess.history().length && app.lastShow.run()) return true;
    const last = app.game.oppMoves[app.game.oppMoves.length - 1];
    const facts = last ? moveFacts(last.fenBefore, last.uci) : null;
    if (app.game.drill && app.game.drill.group === 'mate') {
      // In a mating drill "show me" means the method: from the start it is played out, later the next move is drawn.
      if (!app.game.chess.history().length) { watchDrill(app.game); return true; }
      if (!app.game.over && app.game.chess.turn() === app.game.human) { onHint(); return true; }
    }
    if (!facts) { say({ lines: [T('There is nothing to show yet. Once they have moved, I can show you what their move changed.')] }); return true; }
    app.game.changedAsked = true;
    tell(Show.changeFrames(last.fenBefore, last.uci, app.game.human, Coach.whatChanged(facts)), { title: T`Their move: ${facts.san}`, you: app.game.human, stay: !liveGame() });
    return true;
  }
  return false;
}

// Whether a typed question is answered on the board. Returns true when it has been dealt with.
export function showRequest(q) {
  const clear = () => { if (window.matchMedia('(max-width: 820px)').matches) { $('ask-input').blur(); openAsk(false); } }; // the board is what he wants to see
  const said = saidLine(q);
  if (said) { clear(); youSay(q); playSaid(q, said); return true; }
  if ((NEXT_RE.test(q) || (lang !== 'en' && NEXT_ELSE.test(plain(q)))) && app.mode === 'review' && app.review && app.review.done && !app.opening && app.review.answer) { clear(); youSay(q); playOut(); return true; }
  if (!SHOW_RE.test(q) && !(lang !== 'en' && SHOW_ELSE.test(plain(q)))) return false;
  // With the AI coach, a longer request ("show me why the king cannot take") goes to him: he has the board too.
  if (!bareAsk(q) && (app.ai || Openings.define(q).length || Openings.find(q).length)) return false;
  clear();
  youSay(q);
  if (!showDefault()) say({ lines: [T('There is nothing on the board to show right now.')] });
  return true;
}
