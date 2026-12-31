// Playing on from a position: his own mistakes until each is won back, and the usual mistakes of beginners, punished.

import { scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { L as W, t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Playout from '../../playout.js';
import * as Punish from '../../punish.js';
import { gameAsk, mountReplay, rememberGame } from '../coach/game-talk.js';
import { TALK_HINT, clearLog, say } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { el } from '../core/util.js';
import { notesOf } from '../game/end.js';
import { analyse, engineDown, newGame } from '../game/loop.js';
import { exitReplay, showStep } from '../game/replay.js';
import { dailyDone, dailyOver, dailyStep } from './daily.js';
import { nextStep, runNextStep } from './next-step.js';
import { exitReview } from './review-answer.js';
import { noteDay } from '../pages/home.js';
import { refreshChrome, showView } from '../router.js';

let asked = 0; // only the last tap counts, when two come while the engine is still looking

// How good a position is for one side, in chances to win. A finished game needs no engine.
async function chances(fen, you) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return c.turn() === you ? 0 : 100;
  if (c.isGameOver()) return 50;
  const v = winPct(scoreToCp((await analyse(fen)).lines[0].score));
  return c.turn() === you ? v : 100 - v;
}

const goalText = (goal, n) => (goal.kind === 'win' ? T`You are winning here. Checkmate them, or still be winning after ${n} moves.`
  : goal.kind === 'keep' ? T`You are better here. Checkmate them, or still be better after ${n} moves.`
    : T`Hold this position: ${n} moves without it getting worse.`);

function toBoard() {
  if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
  location.hash = 'play'; showView('board');
}

// One of his own mistakes: the position before the slip, his colour, an opponent at his level.
export async function startPlayout(card) {
  if (!card) return;
  card = app.data.deck.cards.find((c) => c.fen === card.fen) || card;
  const mine = ++asked;
  toBoard();
  let start;
  try { start = await chances(card.fen, new Chess(card.fen).turn()); } catch { engineDown(); return; }
  if (mine !== asked) return;
  const human = new Chess(card.fen).turn(); const goal = Playout.goalFrom(start);
  newGame({ drill: {
    group: 'task', id: 'own', fen: card.fen, human, bot: app.data.profile.bot, limit: Playout.MOVES, goal,
    say: { title: T('Play on from here'), lines: [card.played ? T`You had ${W.side(human)} and played ${card.played} here. This time find something better, then play on.` : T`You have ${W.side(human)}. Find the best move, then play on.`, goalText(goal, Playout.MOVES)] },
    done: (won) => { Playout.noteTry(card, won); app.store.save('deck'); },
    again: () => startPlayout(card),
    next: () => { const c = Playout.nextCard(app.data.deck.cards, card.id); return c && c !== card ? { label: T('Next mistake'), fn: () => startPlayout(c) } : null; },
    standing: () => { const s = Playout.standing(app.data.deck.cards); return T`${s.won} of ${s.all} won back.`; },
  } });
}

// A typical beginner's mistake: it is played in front of him, and he makes them pay for it.
export function startPunish(item) {
  if (!item) return;
  asked += 1;
  toBoard();
  const at = Punish.position(item); const theme = Punish.THEMES[item.theme];
  newGame({ drill: {
    group: 'task', id: item.id, fen: at.before, first: at.uci, human: at.you, bot: app.data.profile.bot, limit: Punish.MOVES, goal: { kind: 'win', need: Punish.NEED },
    say: { title: T('Punish the mistake'), lines: [T`You have ${W.side(at.you)}. Their next move is a mistake that beginners make all the time. Find out why, and make them pay.`, T`Then stay ahead until your move ${Punish.MOVES}.`] },
    after: [T`The mistake was ${at.san}. ${theme.why}`], rule: theme.rule,
    done: (won) => { Punish.note(app.data.profile, item.id, won); app.store.save('profile'); },
    again: () => startPunish(item),
    next: () => { const x = Punish.next(app.data.profile, item.id); return x ? { label: T('Next one'), fn: () => startPunish(x) } : null; },
    standing: () => T`${Punish.won(app.data.profile)} of ${Punish.ITEMS.length} punished.`,
  } });
}

// The end of either: did he reach what was asked, and did he do it on his own?
export async function endTask(g, result, how) {
  const d = g.drill;
  const wait = say({ lines: [T('Give me a moment: I am looking at where this leaves you.')] });
  let end = result === 'win' ? 100 : result === 'loss' ? 0 : 50;
  if (!g.chess.isGameOver() && result === 'draw') { try { end = await chances(g.chess.fen(), g.human); } catch { end = 50; } }
  const kept = g.records.filter((r) => !r.guarded && !r.undone);
  if (wait) wait.remove();
  if (g !== app.game) return;
  const ok = Playout.reached(d.goal, result, end);
  const helped = g.counters.takebacks + g.counters.guardStops + g.counters.reveals > 0;
  noteDay();
  d.done(ok && !helped);
  const over = dailyDone('task');
  const detail = { id: `task-${Date.now()}`, t: Date.now(), bot: g.bot.elo, botName: g.bot.name, human: g.human, result, how, startFen: g.startFen, moves: g.chess.history(), notes: notesOf(g.records) };
  rememberGame({ id: detail.id }, detail, g.records, g);
  const worst = kept.filter((r) => r.diag).sort((a, b) => b.drop - a.drop)[0];
  const lines = [
    result === 'win' ? T('Checkmate.') : ok ? T`You did what was asked. Your chances now: about ${Math.round(end)} in 100.` : result === 'loss' ? how : T`It slipped away. Your chances now: about ${Math.round(end)} in 100.`,
    !ok && worst ? T`It went wrong with ${worst.san}: ${Coach.TAG_LABEL[worst.tag].toLowerCase()}.` : '',
    ok && helped ? T('You had help on the way, so it counts once you do it alone.') : '',
    ...(d.after || []), d.standing(), over ? dailyOver() : '',
  ];
  if (app.mode !== 'game') return;
  document.body.classList.add('resulted');
  sound(ok ? 'right' : 'wrong');
  const next = d.next(); const solved = ok && !helped;
  const again = { label: T('Try again'), primary: !solved, fn: d.again };
  say({
    tone: solved ? 'good' : ok ? 'hint' : 'bad', title: solved ? (d.id === 'own' ? T('Won back') : T('Punished')) : ok ? T('Almost') : T('Not yet'), lines: [...lines, TALK_HINT], rule: d.rule,
    actions: [
      ...(solved ? [next ? { ...next, primary: true } : null] : [again, next]),
      ...(!ok && worst ? [{ label: T('Show me where it went wrong'), fn: () => gameAsk(T('Show me where it went wrong.'), { kind: 'rec', rec: worst }) }] : []),
      ...(dailyStep() || over || !next ? [{ label: T`Next: ${nextStep().label}`, primary: solved && !next, fn: runNextStep }] : []),
      { label: T('Step through it'), fn: () => { mountReplay(detail, null); clearLog(); showStep(0); } },
    ].filter(Boolean),
  });
  refreshChrome();
}

// On the puzzles page: the set of typical mistakes, by kind.
export function punishCard() {
  const card = el('div', 'card'); card.id = 'punish-card';
  card.append(el('h2', '', T('Punish the beginner')), el('p', 'tiny', T`${Punish.won(app.data.profile)} of ${Punish.ITEMS.length} punished.`));
  card.append(el('p', '', T('Mistakes that players around 400 to 900 make in the first moves, taken from real games. They make one, you find out why it is wrong, and then you stay ahead.')));
  const go = el('button', 'accent', T('Give me one')); go.id = 'punish-go';
  go.addEventListener('click', () => startPunish(Punish.next(app.data.profile)));
  const row = el('div', 'row'); row.append(go); card.append(row);
  const list = el('ul', 'themes');
  for (const [key, theme] of Object.entries(Punish.THEMES)) {
    const items = Punish.ITEMS.filter((x) => x.theme === key); if (!items.length) continue;
    const won = items.filter((x) => Punish.isWon(app.data.profile, x.id)).length;
    const li = el('li'); const text = el('div');
    text.append(el('strong', '', theme.title), el('span', 'tiny', ` ${T`${won} of ${items.length}`}`));
    const meter = el('div', 'meter'); const fill = el('i'); fill.style.width = `${(won / items.length) * 100}%`; meter.append(fill); text.append(meter);
    const b = el('button', 'small', T('Practise'));
    b.setAttribute('aria-label', `${T('Practise')}: ${theme.title}`);
    b.addEventListener('click', () => startPunish(Punish.next(app.data.profile, null, key)));
    const buttons = el('div', 'row'); buttons.append(b);
    li.append(text, buttons); list.append(li);
  }
  card.append(list);
  return card;
}
