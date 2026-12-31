// The one-tap questions under the board.

import { t as T } from '../../i18n.js';
import * as Teach from '../../teach.js';
import { position } from '../board/board.js';
import { askCoach } from './ai.js';
import { askHint, gameAsk, talkNow } from './game-talk.js';
import { say } from './log.js';
import { app } from '../core/state.js';
import { $ } from '../core/util.js';
import { onChanged } from '../game/controls.js';
import { explainRecord, showVerdict } from '../game/judge.js';

export function refreshQuick() {
  const talk = talkNow();
  for (const b of document.querySelectorAll('.quick button[data-q="simpler"], .quick button[data-q="deeper"]')) { b.disabled = !app.lastExplain && !(talk && b.dataset.q === 'deeper'); b.hidden = !app.ai && !(app.lastExplain && app.lastExplain.concept) && !(talk && b.dataset.q === 'deeper'); }
  // While a finished game is what a question would be about, the chips are about that game.
  for (const b of document.querySelectorAll('.quick button[data-talk]')) b.hidden = !talk;
  for (const b of document.querySelectorAll('.quick button[data-q="threat"], .quick button[data-q="plan"]')) b.hidden = Boolean(talk) || !(b.dataset.modes || '').split(' ').includes(app.mode);
  for (const b of document.querySelectorAll('.quick button[data-q="mine"]')) b.hidden = Boolean(talk) || !(app.mode === 'game' && app.game && app.game.free && !app.game.over && app.game.records.length);
  if (!app.pendingThought) $('ask-input').placeholder = askHint();
}

export function quick(kind) {
  if (kind === 'mine') {
    const g = app.game;
    if (!g || app.mode !== 'game') return;
    const rec = [...g.records].reverse().find((x) => !x.guarded && !x.undone);
    if (!rec) { say({ lines: [T('You have not moved yet.')] }); return; }
    showVerdict(rec);
    explainRecord(rec);
    return;
  }
  if (kind === 'turn') { gameAsk(T('Show me where the game turned.'), { kind: 'worst' }); return; }
  if (kind === 'bright') { gameAsk(T('Show me the brilliant moves.'), { kind: 'highlights' }); return; }
  // Going deeper on a finished game means its best moments, the first time it is asked.
  if (kind === 'deeper') {
    const talk = talkNow();
    if (talk && !talk.deeper && (!app.lastExplain || app.lastExplain.game)) { gameAsk(T('Go deeper on this game.'), { kind: 'highlights' }); return; }
  }
  if (kind === 'threat') {
    if (!app.game || app.mode !== 'game') return;
    app.game.changedAsked = true;
    onChanged();
    return;
  }
  if (kind === 'plan') {
    const { chess, you } = position();
    const aims = Teach.planAdvice(chess.fen(), you);
    if (app.ai) { askCoach(T('What should my plan be here?'), { intent: 'plan', aims }); return; }
    say({ title: T('Your plan from here'), lines: aims.map((a, i) => `${i + 1}. ${a}`) });
    return;
  }
  if (!app.lastExplain) return;
  const c = app.lastExplain.concept ? Teach.CONCEPTS[app.lastExplain.concept] : null;
  if (app.ai) { askCoach(kind === 'simpler' ? T('Explain that more simply.') : T('Go deeper on that.'), { intent: kind, concept: c, lastExplain: app.lastExplain.text }); return; }
  if (!c) { say({ lines: [T('I have no other way to put that one. Ping the pieces involved and I will describe each of them.')] }); return; }
  if (kind === 'simpler') say({ title: c.name, lines: [c.plain] });
  else say({ title: T`${c.name}: how to spot it`, lines: [c.plain, T`How to spot it: ${c.spot}`], ask: c.ask });
}
