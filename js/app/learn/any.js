// "Is there something here?" In a game nobody says that there is something to find. So some positions hold an idea and
// others hold nothing but a tempting move that fails, and he has to decide first.

import { moveFacts } from '../../analysis.js';
import { L as W, t as T } from '../../i18n.js';
import * as Plan from '../../plan.js';
import { QUIET } from '../../quiet.js';
import * as Show from '../../show.js';
import { syncBoard } from '../board/board.js';
import { legalLine, tell } from '../board/demo.js';
import { lock, say } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { finishCard, nextAction, revealAnswer } from './review-answer.js';
import { puzzleCard, startReview } from './review.js';

const IDEAS = ['free', 'mate1', 'count', 'fork', 'pin', 'discovered'];
const shuffled = (list) => list.map((x) => ({ x, r: Math.random() })).sort((a, b) => a.r - b.r).map((o) => o.x);

// The calm positions take turns, so that none comes back before all have been seen.
function calm(n) {
  const p = app.data.profile; const from = (p.calm || 0) % QUIET.length; p.calm = from + n;
  return Array.from({ length: n }, (_, i) => QUIET[(from + i) % QUIET.length]).map(([fen, best, bad, line]) => ({ id: `calm-${fen}`, fen, best, bad, line, puzzle: true, mixed: true, any: 'no' }));
}
// ideas: positions with something in them; n: how many calm ones go between them.
export const anyCards = (ideas, n) => shuffled([...ideas.map((p) => ({ ...puzzleCard(p, true), any: 'yes' })), ...calm(n)]);

export function startAny() {
  startReview(anyCards(Plan.pickPuzzles(app.data.profile, { themes: IDEAS, n: 5 }), 3), 'puzzles', T('Some of these hold something to win, others do not. In a game nobody tells you which.'));
}

export function askAny(r, card, title) {
  const here = () => r === app.review && r.card === card && r.asked;
  const over = () => { r.asked = null; };
  const calmTalk = (ok) => {
    const good = moveFacts(card.fen, card.best); const bad = moveFacts(card.fen, card.bad);
    const show = { label: T`Show me ${bad.san}`, fn: () => { tell(Show.lineFrames(card.fen, legalLine(card.fen, [card.bad, ...card.line.split(' ')]), r.you, { verdict: true }), { title: T`After ${bad.san}`, tone: 'bad', you: r.you, stay: true, sandbox: true }); } };
    finishCard(ok); sound(ok ? 'right' : 'wrong');
    say({ tone: ok ? 'good' : 'hint', title: ok ? T('Right: nothing to win here') : T('There is nothing to win here'),
      lines: [T`${bad.san} looks like something, but it loses more than it wins.`, T`A calm move such as ${good.san} is enough. Most positions in a game are like this one.`], actions: [show, nextAction()] });
  };
  r.done = true;
  r.asked = {
    hint: () => { if (here()) say({ tone: 'hint', title: T('Hint'), lines: [T('Look at every check and every capture, and count what comes back.')] }); r.hintRung = 1; },
    reveal: () => { if (!here()) return; over(); if (card.any === 'no') { calmTalk(false); return; } r.done = false; revealAnswer(); },
  };
  syncBoard();
  const yes = (b, row) => {
    if (!here()) return; lock(row); over();
    if (card.any === 'no') { calmTalk(false); return; }
    r.done = false; syncBoard();
    say({ tone: 'quiz', title: T('Yes, there is something'), lines: [T('Then play it.')] });
  };
  const no = (b, row) => {
    if (!here()) return; lock(row); over();
    if (card.any === 'no') { calmTalk(!r.hintRung); return; }
    sound('wrong'); r.attempts = 1; r.done = false; syncBoard();
    say({ tone: 'hint', title: T('There is something here'), lines: [T('Look again: every check, every capture. Play it when you see it.')] });
  };
  say({ tone: 'quiz', title, lines: [T`You play ${W.side(r.you)}.`, T('Is there something to win here, or is it a position for a calm move?')], actions: [{ label: T('There is something'), fn: yes }, { label: T('Nothing special'), fn: no }] });
}
